import { HttpException, HttpStatus } from '@nestjs/common';
import type { ProviderName } from '@fluxgate/shared';
import type { CircuitBreakerService } from '../providers/circuit-breaker.service.js';
import type { ProviderError } from '../providers/provider-error.js';
import type { ProviderRouterService } from '../providers/provider-router.service.js';
import type { ProviderCompletionResult } from '../providers/provider.interface.js';
import type { ActiveStreamHandle, ProxyExecutionContext } from './proxy.types.js';

function toUpstreamGatewayException(err: ProviderError | null): HttpException {
  return new HttpException(
    {
      error: {
        message: err?.message ?? 'All eligible upstream providers failed pre-TTFT.',
        type: 'upstream_error',
        param: null,
        code: err?.code ?? 'bad_gateway',
      },
    },
    err?.statusCode === 499 ? 499 : HttpStatus.BAD_GATEWAY,
  );
}

export async function completeWithFailover(
  ctx: ProxyExecutionContext,
  router: ProviderRouterService,
  circuitBreaker: CircuitBreakerService,
): Promise<{
  provider: ProviderName;
  result: ProviderCompletionResult;
  failoverOccurred: boolean;
}> {
  const candidates = router.selectEligibleProviders(ctx.preferredProvider);
  let lastError: ProviderError | null = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const provider = candidates[i];
    if (provider === undefined) continue;
    try {
      const result = await provider.complete({
        request: ctx.request,
        signal: ctx.signal,
        requestId: ctx.requestId,
      });
      circuitBreaker.recordSuccess(provider.name);
      return { provider: provider.name, result, failoverOccurred: i > 0 };
    } catch (error: unknown) {
      lastError = circuitBreaker.recordOutcomeError(provider.name, error, ctx.signal);
      if (ctx.signal.aborted) break;
    }
  }
  throw toUpstreamGatewayException(lastError);
}

export async function openStreamWithPreTtftFailover(
  ctx: ProxyExecutionContext,
  router: ProviderRouterService,
  circuitBreaker: CircuitBreakerService,
): Promise<ActiveStreamHandle> {
  const candidates = router.selectEligibleProviders(ctx.preferredProvider);
  let lastError: ProviderError | null = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const provider = candidates[i];
    if (provider === undefined) continue;
    const iterator = provider
      .stream({ request: ctx.request, signal: ctx.signal, requestId: ctx.requestId })
      [Symbol.asyncIterator]();
    try {
      const first = await iterator.next();
      return { provider, iterator, firstChunk: first.done ? null : first.value, failoverOccurred: i > 0 };
    } catch (error: unknown) {
      await iterator.return?.().catch(() => undefined);
      lastError = circuitBreaker.recordOutcomeError(provider.name, error, ctx.signal);
      if (ctx.signal.aborted) break;
    }
  }
  throw toUpstreamGatewayException(lastError);
}
