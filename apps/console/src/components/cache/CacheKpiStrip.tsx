import type { TelemetrySummary } from '@fluxgate/shared';
import { formatMs, formatPct, formatUsd } from '../common/formatters.js';
import { MetricCard } from '../common/MetricCard.js';

export function CacheKpiStrip({ summary }: { summary: TelemetrySummary | undefined }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <MetricCard
        label="Cache Hit Rate"
        value={summary ? formatPct(summary.cacheHitRate) : '0.0%'}
        tone="text-[#037f0c]"
      />
      <MetricCard
        label="Tokens Saved"
        value={summary ? summary.tokensSaved.toLocaleString() : '0'}
      />
      <MetricCard
        label="Est. Cost Saved"
        value={summary ? formatUsd(summary.estimatedUsdSaved) : '$0.0000'}
        tone="text-[#037f0c]"
      />
      <MetricCard
        label="p50 TTFT"
        value={summary ? formatMs(summary.p50TtftMs) : '0 ms'}
        tone="text-[#0073bb]"
      />
    </div>
  );
}
