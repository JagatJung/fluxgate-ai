import { createHash } from 'node:crypto';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ApiKeyAuthGuard, type ApiKeyLookup } from '../api-key-auth.guard.js';
import { GcraRateLimitGuard } from '../gcra-rate-limit.guard.js';
import { RateLimitHeaderInterceptor } from '../rate-limit-header.interceptor.js';
import { GcraRateLimiterService } from '../gcra-rate-limiter.service.js';
import type { RateLimiter } from '../ratelimit.interface.js';
import { RedisLuaScriptLoader, type RedisEvalClient } from '../redis/redis-lua-loader.service.js';
import { getRequestState } from '../request-context.store.js';

function createMockContext(
  req: Record<string, unknown>,
  headersSent = false,
): { ctx: ExecutionContext; resHeaders: Map<string, string> } {
  const resHeaders = new Map<string, string>();
  const res = {
    headersSent,
    setHeader: (key: string, value: string) => {
      resHeaders.set(key, value);
    },
  };
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as ExecutionContext;
  return { ctx, resHeaders };
}

describe('Rate limit guards, headers, and NOSCRIPT reload', () => {
  it('reloads Lua script automatically on NOSCRIPT error', async () => {
    let loadedCount = 0;
    let firstEval = true;
    const client: RedisEvalClient = {
      script: async () => {
        loadedCount += 1;
        return `sha_${loadedCount}`;
      },
      evalsha: async (sha) => {
        if (firstEval) {
          firstEval = false;
          throw new Error('NOSCRIPT No matching script.');
        }
        return [1, 19, 1, 59900, 1, 0, 0, sha];
      },
    };
    const loader = new RedisLuaScriptLoader(client);
    const result = await loader.executeScript('gcra.lua', ['k1', 'k2'], [10, 20, 60000, 120000, 10]);
    expect(loadedCount).toBe(2);
    expect(Array.isArray(result)).toBe(true);
  });

  it('authenticates valid Bearer key via SHA-256 lookup and rejects missing token', async () => {
    const rawKey = 'fg_demo_local_key_12345';
    const expectedHash = createHash('sha256').update(rawKey).digest('hex');
    const lookup: ApiKeyLookup = {
      findActiveByHash: async (hash) =>
        hash === expectedHash
          ? {
              id: 'key_1',
              name: 'Demo',
              policy: { rpsLimit: 10, rpsBurst: 20, tpmLimit: 60000, tpmBurst: 120000 },
            }
          : null,
    };
    const guard = new ApiKeyAuthGuard(lookup);
    const req: Record<string, unknown> = { headers: { authorization: `Bearer ${rawKey}` } };
    const { ctx } = createMockContext(req);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(getRequestState(req)?.apiKey?.id).toBe('key_1');

    const badReq: Record<string, unknown> = { headers: {} };
    await expect(guard.canActivate(createMockContext(badReq).ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('sets X-RateLimit-* and Retry-After on 429 and attaches headers in interceptor', async () => {
    const limiter: RateLimiter = {
      checkAndConsume: vi.fn().mockResolvedValueOnce({
        allowed: false,
        limitRps: 10,
        remainingRps: 0,
        resetRpsSeconds: 1,
        limitTpm: 60000,
        remainingTpm: 59000,
        resetTpmSeconds: 1,
        retryAfterSeconds: 2,
        violatedDimension: 'rps',
      }),
      reconcileTokens: vi.fn(),
    };
    const lookup: ApiKeyLookup = {
      findActiveByHash: async () => ({
        id: 'key_1',
        name: 'Demo',
        policy: { rpsLimit: 10, rpsBurst: 20, tpmLimit: 60000, tpmBurst: 120000 },
      }),
    };
    const authGuard = new ApiKeyAuthGuard(lookup);
    const rateGuard = new GcraRateLimitGuard(limiter);
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer any' },
      body: { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hello' }] },
    };
    const { ctx, resHeaders } = createMockContext(req);
    await authGuard.canActivate(ctx);
    try {
      await rateGuard.canActivate(ctx);
      expect.unreachable('Expected 429 HttpException');
    } catch (err: unknown) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
    expect(resHeaders.get('X-RateLimit-Limit')).toBe('10');
    expect(resHeaders.get('X-RateLimit-Remaining')).toBe('0');
    expect(resHeaders.get('Retry-After')).toBe('2');

    const interceptor = new RateLimitHeaderInterceptor();
    const { ctx: okCtx, resHeaders: okHeaders } = createMockContext(req);
    const next: CallHandler = { handle: () => of({ ok: true }) };
    interceptor.intercept(okCtx, next);
    expect(okHeaders.get('X-RateLimit-Reset')).toBe('1');
  });

  it('parses dual-dimension TPM rejection and reconciles refund vs debt deltas', async () => {
    const evalCalls: Array<{ sha: string; args: unknown[] }> = [];
    const loader = new RedisLuaScriptLoader({
      script: async () => 'sha_test',
      evalsha: async (sha, _n, ...args) => {
        evalCalls.push({ sha, args });
        return [0, 20, 0, 10, 5, 3, 2];
      },
    });
    const service = new GcraRateLimiterService(loader);
    const policy = { rpsLimit: 10, rpsBurst: 20, tpmLimit: 600, tpmBurst: 1000 };
    const decision = await service.checkAndConsume({ apiKeyId: 'k1', estimatedTokens: 1200, policy });
    expect(decision.allowed).toBe(false);
    expect(decision.violatedDimension).toBe('tpm');
    expect(decision.remainingRps).toBe(20);

    await service.reconcileTokens({ apiKeyId: 'k1', estimatedTokens: 100, actualTokens: 100, policy });
    expect(evalCalls).toHaveLength(1);
    await service.reconcileTokens({ apiKeyId: 'k1', estimatedTokens: 100, actualTokens: 25, policy });
    await service.reconcileTokens({ apiKeyId: 'k1', estimatedTokens: 25, actualTokens: 90, policy });
    expect(evalCalls).toHaveLength(3);
  });
});
