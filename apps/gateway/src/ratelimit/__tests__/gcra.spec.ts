import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Redis } from 'ioredis';
import type { RateLimitPolicy } from '@fluxgate/shared';
import { GcraRateLimiterService } from '../gcra-rate-limiter.service.js';
import { RedisLuaScriptLoader } from '../redis/redis-lua-loader.service.js';

describe('GcraRateLimiterService (Docker Redis Concurrency)', () => {
  const redisUrl = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
  let redis: Redis;
  let limiter: GcraRateLimiterService;

  beforeAll(async () => {
    redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
    await redis.connect();
    await redis.ping();
    limiter = new GcraRateLimiterService(new RedisLuaScriptLoader(redis));
  });

  afterAll(async () => {
    if (redis.status === 'ready') {
      await redis.quit();
    } else {
      redis.disconnect();
    }
  });

  it('enforces exact RPS burst across 50 concurrent Promise.all requests without race bleed', async () => {
    const apiKeyId = `test_burst_${randomUUID()}`;
    const policy: RateLimitPolicy = {
      rpsLimit: 10,
      rpsBurst: 15,
      tpmLimit: 600000,
      tpmBurst: 600000,
    };

    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        limiter.checkAndConsume({ apiKeyId, estimatedTokens: 10, policy }),
      ),
    );

    const allowed = results.filter((r) => r.allowed);
    const rejected = results.filter((r) => !r.allowed);
    expect(allowed).toHaveLength(15);
    expect(rejected).toHaveLength(35);
    expect(rejected.every((r) => r.violatedDimension === 'rps' && r.retryAfterSeconds >= 1)).toBe(
      true,
    );
  });

  it('does not consume RPS capacity when TPM rejects and refunds aborted stream tokens', async () => {
    const apiKeyId = `test_tpm_${randomUUID()}`;
    const policy: RateLimitPolicy = {
      rpsLimit: 10,
      rpsBurst: 20,
      tpmLimit: 60,
      tpmBurst: 100,
    };

    const oversized = await limiter.checkAndConsume({ apiKeyId, estimatedTokens: 120, policy });
    expect(oversized.allowed).toBe(false);
    expect(oversized.violatedDimension).toBe('tpm');
    expect(oversized.remainingRps).toBe(20);
    expect(oversized.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    const reserved = await limiter.checkAndConsume({ apiKeyId, estimatedTokens: 90, policy });
    expect(reserved.allowed).toBe(true);

    const blocked = await limiter.checkAndConsume({ apiKeyId, estimatedTokens: 20, policy });
    expect(blocked.allowed).toBe(false);

    await limiter.reconcileTokens({
      apiKeyId,
      estimatedTokens: 90,
      actualTokens: 15,
      policy,
    });

    const afterRefund = await limiter.checkAndConsume({ apiKeyId, estimatedTokens: 50, policy });
    expect(afterRefund.allowed).toBe(true);

    // Verify token debt when actualTokens > estimatedTokens
    await limiter.reconcileTokens({
      apiKeyId,
      estimatedTokens: 50,
      actualTokens: 110,
      policy,
    });
    const blockedByDebt = await limiter.checkAndConsume({ apiKeyId, estimatedTokens: 20, policy });
    expect(blockedByDebt.allowed).toBe(false);
    expect(blockedByDebt.violatedDimension).toBe('tpm');
  });
});
