import { computePercentile, type GatewayTelemetryEvent, type TelemetrySummary } from '@fluxgate/shared';

const USD_PER_1K_TOKENS = 0.0006;

function tallyEvents(eventsNewestFirst: readonly GatewayTelemetryEvent[]) {
  let cacheHits = 0;
  let cacheMisses = 0;
  let cacheBypasses = 0;
  let tokensSaved = 0;
  const ttftValues: number[] = [];
  for (const event of eventsNewestFirst) {
    ttftValues.push(event.ttftMs);
    if (event.cacheStatus === 'HIT') {
      cacheHits += 1;
      tokensSaved += event.totalTokens;
    } else if (event.cacheStatus === 'MISS') {
      cacheMisses += 1;
    } else {
      cacheBypasses += 1;
    }
  }
  ttftValues.sort((a, b) => a - b);
  return { cacheHits, cacheMisses, cacheBypasses, tokensSaved, ttftValues };
}

export function computeTelemetrySummary(
  eventsNewestFirst: readonly GatewayTelemetryEvent[],
  recentLimit = 50,
): TelemetrySummary {
  const { cacheHits, cacheMisses, cacheBypasses, tokensSaved, ttftValues } =
    tallyEvents(eventsNewestFirst);
  const totalRequests = eventsNewestFirst.length;
  return {
    totalRequests,
    cacheHits,
    cacheMisses,
    cacheBypasses,
    cacheHitRate: totalRequests === 0 ? 0 : Number((cacheHits / totalRequests).toFixed(4)),
    p50TtftMs: computePercentile(ttftValues, 50),
    p95TtftMs: computePercentile(ttftValues, 95),
    tokensSaved,
    estimatedUsdSaved: Number(((tokensSaved / 1000) * USD_PER_1K_TOKENS).toFixed(6)),
    recentLogs: eventsNewestFirst.slice(0, recentLimit),
    timestamp: new Date().toISOString(),
  };
}
