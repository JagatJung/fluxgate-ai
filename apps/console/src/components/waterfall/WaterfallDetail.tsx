import type { GatewayTelemetryEvent } from '@fluxgate/shared';

export function WaterfallDetail({ event }: { event: GatewayTelemetryEvent }) {
  const ttftPct = event.totalLatencyMs > 0
    ? Math.min(100, Math.round((event.ttftMs / event.totalLatencyMs) * 100))
    : 100;
  return (
    <div className="border-t border-zinc-800/80 bg-zinc-950/70 px-4 py-3 font-mono text-xs text-zinc-300">
      <div className="mb-2 flex flex-wrap gap-6">
        <span>req: <strong className="text-zinc-100">{event.requestId}</strong></span>
        <span>tokens: <strong className="text-zinc-100">{event.promptTokens}p + {event.completionTokens}c</strong></span>
        <span>gcra_rem: <strong className="text-zinc-100">{event.rateLimitRemaining ?? 'n/a'}</strong></span>
        <span>circuit: <strong className="text-zinc-100">{event.circuitState ?? 'CACHE'}</strong></span>
        <span>failover: <strong className={event.failoverOccurred ? 'text-amber-400' : 'text-zinc-400'}>{String(event.failoverOccurred)}</strong></span>
        {event.errorCode && <span className="text-rose-400">err: {event.errorCode}</span>}
      </div>
      <div className="flex items-center gap-3">
        <span className="w-24 text-zinc-500">TTFT / Total</span>
        <div className="h-2 flex-1 overflow-hidden rounded bg-zinc-800">
          <div className="h-full bg-emerald-500" style={{ width: `${ttftPct}%` }} />
        </div>
        <span className="text-zinc-400">{event.ttftMs}ms / {event.totalLatencyMs}ms</span>
      </div>
    </div>
  );
}
