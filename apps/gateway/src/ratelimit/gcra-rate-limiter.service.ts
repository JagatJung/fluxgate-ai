import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  RateLimitCheckInput,
  RateLimitDecision,
  ReconcileTokensInput,
} from '@fluxgate/shared';
import type { RateLimiter } from './ratelimit.interface.js';
import { RedisLuaScriptLoader } from './redis/redis-lua-loader.service.js';

function toNumberArray(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length < 7) {
    throw new Error('Unexpected response shape from gcra.lua');
  }
  const out = new Array<number>(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    const num = Number(raw[i]);
    if (!Number.isFinite(num)) {
      throw new Error(`Non-numeric Lua GCRA result element: ${String(raw[i])}`);
    }
    out[i] = num;
  }
  return out;
}

function buildKeys(apiKeyId: string): [string, string] {
  return [`fg:gcra:rps:${apiKeyId}`, `fg:gcra:tpm:${apiKeyId}`];
}

function parseDecision(values: number[], input: RateLimitCheckInput): RateLimitDecision {
  const allowed = (values[0] ?? 0) === 1;
  const violatedCode = values[6] ?? 0;
  const violatedDimension = violatedCode === 1 ? 'rps' : violatedCode === 2 ? 'tpm' : null;
  return {
    allowed,
    limitRps: Math.max(1, Math.round(input.policy.rpsLimit)),
    remainingRps: Math.max(0, Math.round(values[1] ?? 0)),
    resetRpsSeconds: Math.max(0, values[2] ?? 0),
    limitTpm: Math.max(1, Math.round(input.policy.tpmLimit)),
    remainingTpm: Math.max(0, Math.round(values[3] ?? 0)),
    resetTpmSeconds: Math.max(0, values[4] ?? 0),
    retryAfterSeconds: Math.max(0, Math.round(values[5] ?? 0)),
    violatedDimension: allowed ? null : violatedDimension,
  };
}

@Injectable()
export class GcraRateLimiterService implements RateLimiter {
  private readonly logger = new Logger(GcraRateLimiterService.name);

  constructor(@Inject(RedisLuaScriptLoader) private readonly loader: RedisLuaScriptLoader) {}

  async checkAndConsume(input: RateLimitCheckInput): Promise<RateLimitDecision> {
    const keys = buildKeys(input.apiKeyId);
    const args = [
      input.policy.rpsLimit,
      input.policy.rpsBurst,
      input.policy.tpmLimit,
      input.policy.tpmBurst,
      Math.max(1, input.estimatedTokens),
    ];
    const rawResult = await this.loader.executeScript('gcra.lua', keys, args);
    return parseDecision(toNumberArray(rawResult), input);
  }

  async reconcileTokens(input: ReconcileTokensInput): Promise<void> {
    if (input.actualTokens === input.estimatedTokens) {
      return;
    }
    const [, tpmKey] = buildKeys(input.apiKeyId);
    try {
      await this.loader.executeScript('reconcile.lua', [tpmKey], [
        input.policy.tpmLimit,
        input.estimatedTokens,
        input.actualTokens,
      ]);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`TPM reconciliation failed for key=${input.apiKeyId}: ${msg}`);
    }
  }
}
