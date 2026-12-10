import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ChatCompletionRequestSchema } from '@fluxgate/shared';
import type { Request, Response } from 'express';
import { applyRateLimitHeaders } from './rate-limit-headers.helper.js';
import { RATE_LIMITER_TOKEN, type RateLimiter } from './ratelimit.interface.js';
import { getOrCreateRequestState } from './request-context.store.js';
import { estimateRequestTokensForLimit, estimateTextTokens } from './token-estimate.helper.js';

function estimateGenericBodyTokens(body: unknown): number {
  if (typeof body === 'string') {
    return Math.max(1, estimateTextTokens(body));
  }
  const serialized = JSON.stringify(body ?? {});
  return Math.max(1, Math.ceil(serialized.length / 4));
}

function buildRateLimitException(retryAfterSeconds: number, dimension: string | null): HttpException {
  return new HttpException(
    {
      error: {
        message: `Rate limit exceeded (${dimension ?? 'rps'}). Retry after ${retryAfterSeconds}s.`,
        type: 'rate_limit_error',
        param: null,
        code: 'rate_limit_exceeded',
      },
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

@Injectable()
export class GcraRateLimitGuard implements CanActivate {
  constructor(@Inject(RATE_LIMITER_TOKEN) private readonly rateLimiter: RateLimiter) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const state = getOrCreateRequestState(req);
    if (state.apiKey === undefined) {
      throw new Error('GcraRateLimitGuard requires ApiKeyAuthGuard to run first.');
    }

    const parsedChat = ChatCompletionRequestSchema.safeParse(req.body);
    const estimatedTokens = parsedChat.success
      ? estimateRequestTokensForLimit(parsedChat.data)
      : estimateGenericBodyTokens(req.body);
    if (parsedChat.success) {
      state.parsedRequest = parsedChat.data;
    }

    const gcraStart = performance.now();
    const decision = await this.rateLimiter.checkAndConsume({
      apiKeyId: state.apiKey.id,
      estimatedTokens,
      policy: state.apiKey.policy,
    });
    state.gcraMs = Number((performance.now() - gcraStart).toFixed(2));
    state.rateLimitDecision = decision;
    state.estimatedTokens = estimatedTokens;
    applyRateLimitHeaders(res, decision);

    if (!decision.allowed) {
      throw buildRateLimitException(decision.retryAfterSeconds, decision.violatedDimension);
    }
    return true;
  }
}
