import type { GatewayTelemetryEvent } from '@fluxgate/shared';

interface PhaseSegment {
  label: string;
  ms: number;
  color: string;
}

function buildPhases(event: GatewayTelemetryEvent): { segments: readonly PhaseSegment[]; measured: boolean } {
  const total = Math.max(1, event.totalLatencyMs);
  if (event.phaseTimings !== undefined) {
    const { gcraMs, cacheLookupMs, upstreamTtftMs } = event.phaseTimings;
    const streamMs = Math.max(0, Number((total - gcraMs - cacheLookupMs - upstreamTtftMs).toFixed(2)));
    return {
      measured: true,
      segments: [
        { label: 'GCRA Check', ms: gcraMs, color: '#0073bb' },
        { label: 'Cache Lookup', ms: cacheLookupMs, color: '#037f0c' },
        { label: 'Upstream TTFT', ms: upstreamTtftMs, color: '#ec7211' },
        { label: 'Stream Complete', ms: streamMs, color: '#545b64' },
      ],
    };
  }
  const gcraMs = Math.min(total, Math.max(1, Math.round(total * 0.04)));
  const cacheMs = event.cacheStatus === 'BYPASS' ? 0 : Math.min(total - gcraMs, Math.max(2, Math.round(event.ttftMs * 0.4)));
  const upstreamMs = event.cacheStatus === 'HIT' ? 0 : Math.max(0, Math.round(event.ttftMs - gcraMs - cacheMs));
  const streamMs = Math.max(0, Math.round(total - event.ttftMs));
  return {
    measured: false,
    segments: [
      { label: 'GCRA Check', ms: gcraMs, color: '#0073bb' },
      { label: 'Cache Lookup', ms: cacheMs, color: '#037f0c' },
      { label: 'Upstream TTFT', ms: upstreamMs, color: '#ec7211' },
      { label: 'Stream Complete', ms: streamMs, color: '#545b64' },
    ],
  };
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
  const { segments, measured } = buildPhases(event);
  const total = Math.max(0.01, segments.reduce((acc, p) => acc + p.ms, 0));
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#545b64]">
        <span>Request Phase Timing Breakdown {measured ? '(Measured)' : '(Estimated)'}</span>
        <span className="font-mono text-[#16191f]">TTFT {event.ttftMs} ms / Total {event.totalLatencyMs} ms</span>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-[2px] border border-[#d5dbdb] bg-[#fafafa]">
        {segments.map((p) => (p.ms > 0 ? <div key={p.label} title={`${p.label}: ${p.ms} ms`} style={{ width: `${(p.ms / total) * 100}%`, backgroundColor: p.color }} className="h-full border-r border-white/40 last:border-r-0" /> : null))}
      </div>
      <PhaseLegend phases={segments} />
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
