import type { RateLimitDecision, RateLimitHeaders } from '@fluxgate/shared';
import type { Response } from 'express';

export function buildRateLimitHeaders(decision: RateLimitDecision): RateLimitHeaders {
  const useTpm = decision.violatedDimension === 'tpm';
  const limit = useTpm ? decision.limitTpm : decision.limitRps;
  const remaining = useTpm ? decision.remainingTpm : decision.remainingRps;
  const reset = useTpm ? decision.resetTpmSeconds : decision.resetRpsSeconds;

  const headers: RateLimitHeaders = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(remaining),
    'X-RateLimit-Reset': String(Math.ceil(reset)),
  };
  if (!decision.allowed && decision.retryAfterSeconds > 0) {
    headers['Retry-After'] = String(decision.retryAfterSeconds);
  }
  return headers;
}

export function applyRateLimitHeaders(res: Response, decision: RateLimitDecision): void {
  const headers = buildRateLimitHeaders(decision);
  res.setHeader('X-RateLimit-Limit', headers['X-RateLimit-Limit']);
  res.setHeader('X-RateLimit-Remaining', headers['X-RateLimit-Remaining']);
  res.setHeader('X-RateLimit-Reset', headers['X-RateLimit-Reset']);
  if (headers['Retry-After'] !== undefined) {
    res.setHeader('Retry-After', headers['Retry-After']);
  }
}
