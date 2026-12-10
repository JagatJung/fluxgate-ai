import type {
  ChatCompletionRequest,
  RateLimitCheckInput,
  RateLimitDecision,
  RateLimitPolicy,
  ReconcileTokensInput,
} from '@fluxgate/shared';

export const RATE_LIMITER_TOKEN = Symbol('RATE_LIMITER_TOKEN');
export const REDIS_CLIENT_TOKEN = Symbol('REDIS_CLIENT_TOKEN');

export interface AuthenticatedApiKey {
  id: string;
  name: string;
  policy: RateLimitPolicy;
}

export interface RateLimiter {
  checkAndConsume(input: RateLimitCheckInput): Promise<RateLimitDecision>;
  reconcileTokens(input: ReconcileTokensInput): Promise<void>;
}

export interface RequestGatewayState {
  requestId: string;
  apiKey?: AuthenticatedApiKey | undefined;
  rateLimitDecision?: RateLimitDecision | undefined;
  gcraMs?: number | undefined;
  estimatedTokens?: number | undefined;
  parsedRequest?: ChatCompletionRequest | undefined;
}
