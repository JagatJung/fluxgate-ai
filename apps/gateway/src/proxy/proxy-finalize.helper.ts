import type { GatewayTelemetryEvent } from '@fluxgate/shared';
import type { CircuitBreakerService } from '../providers/circuit-breaker.service.js';
import type { RateLimiter } from '../ratelimit/ratelimit.interface.js';
import type { ProxyExecutionContext, UsageLogMeta } from './proxy.types.js';
import type { GatewayRequestLogger } from './request-logger.service.js';

function buildTelemetryEvent(
  ctx: ProxyExecutionContext,
  meta: UsageLogMeta,
  totalTokens: number,
  circuitBreaker: CircuitBreakerService,
): GatewayTelemetryEvent {
  return {
    requestId: ctx.requestId,
    timestamp: new Date().toISOString(),
    apiKeyId: ctx.apiKeyId,
    model: ctx.request.model,
    provider: meta.provider,
    statusCode: meta.statusCode,
    ttftMs: meta.ttftMs,
    totalLatencyMs: Date.now() - meta.startMs,
    promptTokens: meta.promptTokens,
    completionTokens: meta.completionTokens,
    totalTokens,
    cacheStatus: meta.cacheStatus,
    cacheSimilarity: meta.cacheSimilarity,
    rateLimitRemaining: ctx.rateLimitRemaining,
    circuitState: meta.provider ? circuitBreaker.getState(meta.provider) : null,
    failoverOccurred: meta.failoverOccurred,
    errorCode: meta.errorCode,
    ...(meta.phaseTimings !== undefined ? { phaseTimings: meta.phaseTimings } : {}),
  };
}

export function finalizeProxyRequest(
  ctx: ProxyExecutionContext,
  meta: UsageLogMeta,
  rateLimiter: RateLimiter,
  circuitBreaker: CircuitBreakerService,
  requestLogger: GatewayRequestLogger,
): void {
  const reportedTokens = meta.promptTokens + meta.completionTokens;
  const actualTokens = meta.reconcileActualTokens ?? reportedTokens;
  void rateLimiter
    .reconcileTokens({
      apiKeyId: ctx.apiKeyId,
      estimatedTokens: ctx.estimatedTokens,
      actualTokens,
      policy: ctx.policy,
    })
    .catch(() => undefined);
  requestLogger.logAsync(buildTelemetryEvent(ctx, meta, reportedTokens, circuitBreaker));
}
