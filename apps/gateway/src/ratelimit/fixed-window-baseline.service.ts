import { Inject, Injectable } from '@nestjs/common';
import {
  RateLimitDecisionSchema,
  type RateLimitCheckInput,
  type RateLimitDecision,
  type ReconcileTokensInput,
} from '@fluxgate/shared';
import { REDIS_CLIENT_TOKEN, type RateLimiter } from './ratelimit.interface.js';

export interface FixedWindowRedisClient {
  incr(key: string): Promise<number>;
  incrby(key: string, increment: number): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

@Injectable()
export class FixedWindowBaselineService implements RateLimiter {
  constructor(@Inject(REDIS_CLIENT_TOKEN) private readonly redis: FixedWindowRedisClient) {}

  async checkAndConsume(input: RateLimitCheckInput): Promise<RateLimitDecision> {
    const nowSec = Math.floor(Date.now() / 1000);
    const rpsKey = `fg:fw:rps:${input.apiKeyId}:${nowSec}`;
    const tpmKey = `fg:fw:tpm:${input.apiKeyId}:${Math.floor(nowSec / 60)}`;

    const rpsCount = await this.incrementWindow(rpsKey, 1, 2);
    const tpmCount = await this.incrementWindow(tpmKey, input.estimatedTokens, 65);
    const rpsAllowed = rpsCount <= input.policy.rpsBurst;
    const tpmAllowed = tpmCount <= input.policy.tpmBurst;
    const allowed = rpsAllowed && tpmAllowed;

    return RateLimitDecisionSchema.parse({
      allowed,
      limitRps: Math.round(input.policy.rpsLimit),
      remainingRps: Math.max(0, input.policy.rpsBurst - rpsCount),
      resetRpsSeconds: 1,
      limitTpm: Math.round(input.policy.tpmLimit),
      remainingTpm: Math.max(0, input.policy.tpmBurst - tpmCount),
      resetTpmSeconds: 60 - (nowSec % 60),
      retryAfterSeconds: allowed ? 0 : !rpsAllowed ? 1 : 60 - (nowSec % 60),
      violatedDimension: allowed ? null : !rpsAllowed ? 'rps' : 'tpm',
    });
  }

  async reconcileTokens(_input: ReconcileTokensInput): Promise<void> {
    // Fixed-window baseline intentionally lacks post-stream reconciliation.
  }

  private async incrementWindow(key: string, amount: number, ttlSec: number): Promise<number> {
    const next = amount === 1 ? await this.redis.incr(key) : await this.redis.incrby(key, amount);
    if (next <= amount) {
      await this.redis.expire(key, ttlSec);
    }
    return next;
  }
}
