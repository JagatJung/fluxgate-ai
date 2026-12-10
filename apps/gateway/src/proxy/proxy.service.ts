import { HttpException, Inject, Injectable, Optional } from '@nestjs/common';
import type { ChatCompletionResponse, ProviderName } from '@fluxgate/shared';
import type { SemanticCacheHit } from '../cache/semantic-cache.repository.js';
import type { CacheLookupOutcome, SemanticCacheService } from '../cache/semantic-cache.service.js';
import { SemanticCacheService as SemanticCacheToken } from '../cache/semantic-cache.service.js';
import { CircuitBreakerService } from '../providers/circuit-breaker.service.js';
import { ProviderRouterService } from '../providers/provider-router.service.js';
import type { ProviderCompletionResult } from '../providers/provider.interface.js';
import { RATE_LIMITER_TOKEN, type RateLimiter } from '../ratelimit/ratelimit.interface.js';
import { completeWithFailover, openStreamWithPreTtftFailover } from './proxy-failover.helper.js';
import { finalizeProxyRequest } from './proxy-finalize.helper.js';
import type { ActiveStreamHandle, GatewayHttpResponse, ProxyExecutionContext, StreamPumpResult } from './proxy.types.js';
import { REQUEST_LOGGER_TOKEN, type GatewayRequestLogger } from './request-logger.service.js';
import { SseFormatter } from './sse-formatter.js';
import { pumpSseStream, writePreTtftError, writeSseHeaders } from './sse-stream-pump.helper.js';
import { TokenEstimator } from './token-estimator.js';

@Injectable()
export class ProxyService {
  constructor(
    @Inject(ProviderRouterService) private readonly router: ProviderRouterService,
    @Inject(CircuitBreakerService) private readonly circuitBreaker: CircuitBreakerService,
    @Inject(RATE_LIMITER_TOKEN) private readonly rateLimiter: RateLimiter,
    @Inject(SseFormatter) private readonly sse: SseFormatter,
    @Inject(TokenEstimator) private readonly estimator: TokenEstimator,
    @Inject(REQUEST_LOGGER_TOKEN) private readonly requestLogger: GatewayRequestLogger,
    @Optional() @Inject(SemanticCacheToken) private readonly semanticCache?: SemanticCacheService,
  ) {}

  async handleNonStreaming(ctx: ProxyExecutionContext, res: GatewayHttpResponse): Promise<ChatCompletionResponse> {
    const startMs = Date.now();
    const { outcome: cacheOutcome, cacheLookupMs } = await this.lookupCacheTimed(ctx);
    if (cacheOutcome.status === 'HIT' && this.semanticCache !== undefined) {
      const response = this.semanticCache.replayNonStreamingHit(ctx.requestId, ctx.request.model, cacheOutcome.hit, res);
      this.finalizeCacheHit(ctx, cacheOutcome.hit, startMs, cacheLookupMs);
      return response;
    }
    res.setHeader('X-Cache-Status', cacheOutcome.status);
    return this.executeNonStreamingUpstream(ctx, res, cacheOutcome, startMs, cacheLookupMs);
  }

  async handleStreaming(ctx: ProxyExecutionContext, res: GatewayHttpResponse): Promise<void> {
    const startMs = Date.now();
    const { outcome: cacheOutcome, cacheLookupMs } = await this.lookupCacheTimed(ctx);
    if (cacheOutcome.status === 'HIT' && this.semanticCache !== undefined) {
      this.semanticCache.replayStreamingHit(ctx.requestId, ctx.request.model, cacheOutcome.hit, res);
      this.finalizeCacheHit(ctx, cacheOutcome.hit, startMs, cacheLookupMs);
      return;
    }
    await this.executeStreamingUpstream(ctx, res, cacheOutcome, startMs, cacheLookupMs);
  }

  private async lookupCacheTimed(ctx: ProxyExecutionContext): Promise<{ outcome: CacheLookupOutcome; cacheLookupMs: number }> {
    if (this.semanticCache === undefined) return { outcome: { status: 'BYPASS', bypassReason: 'cache_unconfigured' }, cacheLookupMs: 0 };
    const t0 = performance.now();
    const outcome = await this.semanticCache.lookup({
      apiKeyId: ctx.apiKeyId, request: ctx.request,
      bypassHeader: ctx.cacheBypass, thresholdHeader: ctx.cacheThreshold, signal: ctx.signal,
    });
    return { outcome, cacheLookupMs: Number((performance.now() - t0).toFixed(2)) };
  }

  private finalizeCacheHit(ctx: ProxyExecutionContext, hit: SemanticCacheHit, startMs: number, cacheLookupMs: number): void {
    finalizeProxyRequest(ctx, {
      provider: null, statusCode: 200, startMs, ttftMs: Date.now() - startMs,
      promptTokens: hit.promptTokens, completionTokens: hit.completionTokens,
      reconcileActualTokens: 0, cacheStatus: 'HIT', cacheSimilarity: hit.similarity,
      failoverOccurred: false, errorCode: null,
      phaseTimings: { gcraMs: ctx.gcraMs ?? 0, cacheLookupMs, upstreamTtftMs: 0 },
    }, this.rateLimiter, this.circuitBreaker, this.requestLogger);
  }

  private async executeNonStreamingUpstream(
    ctx: ProxyExecutionContext, res: GatewayHttpResponse, cacheOutcome: CacheLookupOutcome, startMs: number, cacheLookupMs: number,
  ): Promise<ChatCompletionResponse> {
    let statusCode = 200;
    let errorCode: string | null = null;
    let outcome: { provider: ProviderName; result: ProviderCompletionResult; failoverOccurred: boolean } | null = null;
    const upStart = performance.now();
    try {
      outcome = await completeWithFailover(ctx, this.router, this.circuitBreaker);
      res.setHeader('X-FluxGate-Provider', outcome.provider);
      res.setHeader('X-FluxGate-Failover', String(outcome.failoverOccurred));
      this.scheduleCacheWrite(cacheOutcome, outcome.result.model, outcome.result.content, outcome.result.promptTokens, outcome.result.completionTokens);
      return this.sse.formatCompletionJson({
        id: ctx.requestId, created: Math.floor(startMs / 1000), model: outcome.result.model,
        content: outcome.result.content, finishReason: outcome.result.finishReason,
        promptTokens: outcome.result.promptTokens, completionTokens: outcome.result.completionTokens,
      });
    } catch (error: unknown) {
      statusCode = error instanceof HttpException ? error.getStatus() : 502;
      errorCode = error instanceof Error ? error.name : 'upstream_failed';
      throw error;
    } finally {
      finalizeProxyRequest(ctx, {
        provider: outcome?.provider ?? null, statusCode, startMs, ttftMs: Date.now() - startMs,
        promptTokens: outcome?.result.promptTokens ?? 0, completionTokens: outcome?.result.completionTokens ?? 0,
        cacheStatus: cacheOutcome.status, cacheSimilarity: null, failoverOccurred: outcome?.failoverOccurred ?? false, errorCode,
        phaseTimings: { gcraMs: ctx.gcraMs ?? 0, cacheLookupMs, upstreamTtftMs: Number((performance.now() - upStart).toFixed(2)) },
      }, this.rateLimiter, this.circuitBreaker, this.requestLogger);
    }
  }

  private async executeStreamingUpstream(
    ctx: ProxyExecutionContext, res: GatewayHttpResponse, cacheOutcome: CacheLookupOutcome, startMs: number, cacheLookupMs: number,
  ): Promise<void> {
    let ttftMs = 0;
    let upstreamTtftMs = 0;
    let statusCode = 200;
    let active: ActiveStreamHandle | null = null;
    let stats: StreamPumpResult = { emittedText: '', reportedPrompt: undefined, reportedCompletion: undefined, errorCode: null };
    const upStart = performance.now();
    try {
      active = await openStreamWithPreTtftFailover(ctx, this.router, this.circuitBreaker);
      upstreamTtftMs = Number((performance.now() - upStart).toFixed(2));
      ttftMs = Date.now() - startMs;
      writeSseHeaders(res, active.provider.name, active.failoverOccurred, cacheOutcome.status);
      stats = await pumpSseStream(ctx, active, res, this.sse, this.circuitBreaker);
    } catch (error: unknown) {
      upstreamTtftMs = Number((performance.now() - upStart).toFixed(2));
      statusCode = error instanceof HttpException ? error.getStatus() : 502;
      stats.errorCode = error instanceof Error ? error.name : 'upstream_failed';
      writePreTtftError(res, error, statusCode);
    } finally {
      this.finalizeStreamWithCache(ctx, active, cacheOutcome, stats, statusCode, startMs, ttftMs, cacheLookupMs, upstreamTtftMs);
    }
  }

  private finalizeStreamWithCache(
    ctx: ProxyExecutionContext, active: ActiveStreamHandle | null, cacheOutcome: CacheLookupOutcome,
    stats: StreamPumpResult, statusCode: number, startMs: number, ttftMs: number, cacheLookupMs: number, upstreamTtftMs: number,
  ): void {
    const promptTokens = stats.reportedPrompt ?? (stats.emittedText.length > 0 ? this.estimator.estimatePrompt(ctx.request.messages) : 0);
    const completionTokens = this.estimator.resolveCompletionTokens(stats.emittedText, stats.reportedCompletion);
    if (statusCode === 200 && stats.errorCode === null && !ctx.signal.aborted && stats.emittedText.length > 0) {
      this.scheduleCacheWrite(cacheOutcome, ctx.request.model, stats.emittedText, promptTokens, completionTokens);
    }
    finalizeProxyRequest(ctx, {
      provider: active?.provider.name ?? null, statusCode, startMs, ttftMs, promptTokens, completionTokens,
      cacheStatus: cacheOutcome.status, cacheSimilarity: null,
      failoverOccurred: active?.failoverOccurred ?? false, errorCode: stats.errorCode,
      phaseTimings: { gcraMs: ctx.gcraMs ?? 0, cacheLookupMs, upstreamTtftMs },
    }, this.rateLimiter, this.circuitBreaker, this.requestLogger);
  }

  private scheduleCacheWrite(
    cacheOutcome: CacheLookupOutcome, model: string, content: string, promptTokens: number, completionTokens: number,
  ): void {
    if (cacheOutcome.status !== 'MISS' || this.semanticCache === undefined || content.length === 0) return;
    this.semanticCache.writeBackAsync({
      cacheNamespace: cacheOutcome.cacheNamespace, promptText: cacheOutcome.promptText,
      embedding: cacheOutcome.embedding, model, content, promptTokens, completionTokens,
    });
  }
}
