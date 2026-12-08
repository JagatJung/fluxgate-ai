import type { GatewayTelemetryEvent, TelemetrySummary } from '@fluxgate/shared';
import { computePercentile, formatMs, formatPct } from '../common/formatters.js';

interface ResourceSummaryStripProps {
  events: readonly GatewayTelemetryEvent[];
  summary: TelemetrySummary | undefined;
}

interface SummaryCell {
  label: string;
  value: string;
  tone?: string;
}

function buildSummaryCells(
  events: readonly GatewayTelemetryEvent[],
  summary: TelemetrySummary | undefined,
): readonly SummaryCell[] {
  const cachedTtfts = events.filter((e) => e.cacheStatus === 'HIT').map((e) => e.ttftMs);
  const upstreamTtfts = events.filter((e) => e.cacheStatus !== 'HIT').map((e) => e.ttftMs);
  const totalReq = summary ? summary.totalRequests : events.length;
  const hitCount = events.filter((e) => e.cacheStatus === 'HIT').length;
  const hitRate = summary
    ? summary.cacheHitRate
    : events.length > 0
      ? hitCount / events.length
      : 0;
  const tokensSaved = summary
    ? summary.tokensSaved
    : events.filter((e) => e.cacheStatus === 'HIT').reduce((acc, e) => acc + e.totalTokens, 0);

  return [
    { label: 'Total Requests', value: totalReq.toLocaleString() },
    { label: 'Cache Hit Rate (%)', value: formatPct(hitRate), tone: 'text-[#037f0c]' },
    { label: 'p95 Cached TTFT (ms)', value: formatMs(computePercentile(cachedTtfts, 95)) },
    {
      label: 'p95 Upstream TTFT (ms)',
      value: formatMs(upstreamTtfts.length > 0 ? computePercentile(upstreamTtfts, 95) : (summary?.p95TtftMs ?? 0)),
    },
    { label: 'Tokens Saved', value: tokensSaved.toLocaleString() },
  ];
}

export function ResourceSummaryStrip({ events, summary }: ResourceSummaryStripProps) {
  const cells = buildSummaryCells(events, summary);
  return (
    <section
      aria-label="Gateway resource summary"
      className="aws-panel mb-4 grid grid-cols-2 divide-y divide-[#eaeded] sm:grid-cols-5 sm:divide-x sm:divide-y-0"
    >
      {cells.map((cell) => (
        <div key={cell.label} className="px-4 py-3">
          <p className="text-[12px] font-medium text-[#545b64]">{cell.label}</p>
          <p className={`mt-1 font-mono text-[20px] font-bold leading-tight ${cell.tone ?? 'text-[#16191f]'}`}>
            {cell.value}
          </p>
        </div>
      ))}
    </section>
  );
}
