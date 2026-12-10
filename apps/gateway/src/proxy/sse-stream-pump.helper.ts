import { HttpException } from '@nestjs/common';
import type { CacheStatus, ProviderName } from '@fluxgate/shared';
import { initSseResponse } from '../common/sse-response.helper.js';
import type { CircuitBreakerService } from '../providers/circuit-breaker.service.js';
import type { ProviderError } from '../providers/provider-error.js';
import type { ProviderStreamChunk } from '../providers/provider.interface.js';
import type {
  ActiveStreamHandle,
  GatewayHttpResponse,
  ProxyExecutionContext,
  StreamPumpResult,
} from './proxy.types.js';
import type { SseFormatter } from './sse-formatter.js';

interface StreamStatsAccumulator {
  emittedParts: string[];
  reportedPrompt: number | undefined;
  reportedCompletion: number | undefined;
}

export function writeSseHeaders(
  res: GatewayHttpResponse,
  provider: ProviderName,
  failover: boolean,
  cacheStatus: CacheStatus = 'BYPASS',
): void {
  initSseResponse(res, {
    'X-Cache-Status': cacheStatus,
    'X-FluxGate-Provider': provider,
    'X-FluxGate-Failover': String(failover),
  });
}

export function writePreTtftError(res: GatewayHttpResponse, error: unknown, statusCode: number): void {
  if (res.headersSent || res.writableEnded) return;
  const payload =
    error instanceof HttpException
      ? error.getResponse()
      : {
          error: {
            message: error instanceof Error ? error.message : 'Upstream provider failure',
            type: 'upstream_error',
            param: null,
            code: 'bad_gateway',
          },
        };
  res.status(statusCode);
  res.json(payload);
}

function writeChunkFrame(
  res: GatewayHttpResponse, sse: SseFormatter, ctx: ProxyExecutionContext,
  chunk: ProviderStreamChunk, created: number, includeRole: boolean,
): void {
  res.write(sse.formatChunk({
    id: ctx.requestId, created, model: ctx.request.model,
    content: chunk.contentDelta, includeRole, finishReason: chunk.finishReason,
  }));
}

async function drainChunks(
  ctx: ProxyExecutionContext, active: ActiveStreamHandle, res: GatewayHttpResponse,
  sse: SseFormatter, created: number, stats: StreamStatsAccumulator,
): Promise<void> {
  let isFirst = true;
  let current = active.firstChunk;
  while (current !== null && !ctx.signal.aborted) {
    if (current.contentDelta.length > 0) stats.emittedParts.push(current.contentDelta);
    stats.reportedPrompt = current.promptTokens ?? stats.reportedPrompt;
    stats.reportedCompletion = current.completionTokens ?? stats.reportedCompletion;
    writeChunkFrame(res, sse, ctx, current, created, isFirst);
    isFirst = false;
    const next = await active.iterator.next();
    current = next.done ? null : next.value;
  }
}

function writeMidStreamError(
  res: GatewayHttpResponse, sse: SseFormatter, ctx: ProxyExecutionContext,
  created: number, provErr: ProviderError,
): void {
  if (res.writableEnded) return;
  res.write(sse.formatErrorChunk({ id: ctx.requestId, created, model: ctx.request.model, message: provErr.message, code: provErr.code }));
  res.write(sse.formatDone());
  res.end();
}

function completePumpSuccess(
  ctx: ProxyExecutionContext, active: ActiveStreamHandle, res: GatewayHttpResponse,
  sse: SseFormatter, circuitBreaker: CircuitBreakerService, stats: StreamStatsAccumulator,
): StreamPumpResult {
  if (ctx.signal.aborted) circuitBreaker.releaseProbe(active.provider.name);
  else {
    circuitBreaker.recordSuccess(active.provider.name);
    res.write(sse.formatDone());
  }
  if (!res.writableEnded) res.end();
  return {
    emittedText: stats.emittedParts.join(''),
    reportedPrompt: stats.reportedPrompt,
    reportedCompletion: stats.reportedCompletion,
    errorCode: null,
  };
}

export async function pumpSseStream(
  ctx: ProxyExecutionContext, active: ActiveStreamHandle, res: GatewayHttpResponse,
  sse: SseFormatter, circuitBreaker: CircuitBreakerService,
): Promise<StreamPumpResult> {
  const created = Math.floor(Date.now() / 1000);
  const stats: StreamStatsAccumulator = { emittedParts: [], reportedPrompt: undefined, reportedCompletion: undefined };
  try {
    await drainChunks(ctx, active, res, sse, created, stats);
    return completePumpSuccess(ctx, active, res, sse, circuitBreaker, stats);
  } catch (error: unknown) {
    const provErr = circuitBreaker.recordOutcomeError(active.provider.name, error, ctx.signal);
    writeMidStreamError(res, sse, ctx, created, provErr);
    return {
      emittedText: stats.emittedParts.join(''),
      reportedPrompt: stats.reportedPrompt,
      reportedCompletion: stats.reportedCompletion,
      errorCode: provErr.code,
    };
  } finally {
    await active.iterator.return?.().catch(() => undefined);
  }
}
