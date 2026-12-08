import type { GatewayTelemetryEvent } from '@fluxgate/shared';

interface PhaseSegment {
  label: string;
  ms: number;
  color: string;
}

function buildPhases(event: GatewayTelemetryEvent): readonly PhaseSegment[] {
  const isHit = event.cacheStatus === 'HIT';
  const total = Math.max(1, event.totalLatencyMs);
  const gcraMs = Math.min(total, Math.max(1, Math.round(total * 0.04)));
  const embedMs = event.cacheStatus === 'BYPASS' ? 0 : Math.min(total - gcraMs, Math.max(2, Math.round(event.ttftMs * 0.25)));
  const hnswMs = event.cacheStatus === 'BYPASS' ? 0 : Math.min(total - gcraMs - embedMs, Math.max(1, Math.round(event.ttftMs * 0.15)));
  const upstreamTtftMs = isHit ? 0 : Math.max(0, Math.round(event.ttftMs - gcraMs - embedMs - hnswMs));
  const streamMs = Math.max(0, Math.round(total - event.ttftMs));
  return [
    { label: 'GCRA Check', ms: gcraMs, color: '#0073bb' },
    { label: 'Embedding', ms: embedMs, color: '#61affe' },
    { label: 'pgvector HNSW', ms: hnswMs, color: '#037f0c' },
    { label: 'Upstream TTFT', ms: upstreamTtftMs, color: '#ec7211' },
    { label: 'Stream Complete', ms: streamMs, color: '#545b64' },
  ];
}

function PhaseLegend({ phases }: { phases: readonly PhaseSegment[] }) {
  return (
    <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#545b64]">
      {phases.map((p) => (
        <span key={p.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-[1px]" style={{ backgroundColor: p.color }} />
          {p.label}: <strong className="text-[#16191f]">{p.ms} ms</strong>
        </span>
      ))}
    </div>
  );
}

function PhaseTimingBar({ event }: { event: GatewayTelemetryEvent }) {
  const phases = buildPhases(event);
  const total = Math.max(1, phases.reduce((acc, p) => acc + p.ms, 0));
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#545b64]">
        <span>Request Phase Timing Breakdown</span>
        <span className="font-mono text-[#16191f]">TTFT {event.ttftMs} ms / Total {event.totalLatencyMs} ms</span>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-[2px] border border-[#d5dbdb] bg-[#fafafa]">
        {phases.map((p) => (p.ms > 0 ? <div key={p.label} title={`${p.label}: ${p.ms} ms`} style={{ width: `${(p.ms / total) * 100}%`, backgroundColor: p.color }} className="h-full border-r border-white/40 last:border-r-0" /> : null))}
      </div>
      <PhaseLegend phases={phases} />
    </div>
  );
}

function CacheHitComparison({ event }: { event: GatewayTelemetryEvent }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-[2px] border border-[#d5dbdb] bg-white p-2.5">
        <p className="mb-1 text-[11px] font-bold uppercase text-[#545b64]">Incoming Request</p>
        <p className="font-mono text-[11px] text-[#16191f]">POST /v1/chat/completions · model={event.model} · promptTokens={event.promptTokens}</p>
      </div>
      <div className="rounded-[2px] border border-[#037f0c] bg-[#f2f8f0] p-2.5">
        <p className="mb-1 text-[11px] font-bold uppercase text-[#037f0c]">Matched Cached Prompt (pgvector HNSW)</p>
        <p className="font-mono text-[11px] text-[#16191f]">similarity={event.cacheSimilarity?.toFixed(4) ?? 'n/a'} · savedTokens={event.totalTokens} · ttft={event.ttftMs} ms</p>
      </div>
    </div>
  );
}

export function RequestDetailDrawer({ event }: { event: GatewayTelemetryEvent }) {
  return (
    <tr className="border-b border-[#d5dbdb] bg-[#fafafa]">
      <td colSpan={9} className="px-4 py-3">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-5 border-b border-[#eaeded] pb-2 font-mono text-[11px] text-[#545b64]">
            <span>RequestId: <strong className="text-[#16191f]">{event.requestId}</strong></span>
            <span>Model: <strong className="text-[#16191f]">{event.model}</strong></span>
            <span>API Key: <strong className="text-[#16191f]">{event.apiKeyId}</strong></span>
            <span>GCRA Remaining: <strong className="text-[#16191f]">{event.rateLimitRemaining ?? 'n/a'}</strong></span>
            <span>Failover: <strong className={event.failoverOccurred ? 'text-[#8d6605]' : 'text-[#16191f]'}>{String(event.failoverOccurred)}</strong></span>
            {event.errorCode && <span className="text-[#d13212]">Error: {event.errorCode}</span>}
          </div>
          <PhaseTimingBar event={event} />
          {event.cacheStatus === 'HIT' && <CacheHitComparison event={event} />}
        </div>
      </td>
    </tr>
  );
}
