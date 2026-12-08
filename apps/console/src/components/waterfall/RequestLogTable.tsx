import { Fragment, useState } from 'react';
import type { GatewayTelemetryEvent } from '@fluxgate/shared';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { formatMs, formatUtcTime } from '../common/formatters.js';
import { CacheStatusBadge, CircuitStateBadge, HttpStatusBadge } from '../common/StatusBadge.js';
import { RequestDetailDrawer } from './RequestDetailDrawer.js';

const HEADERS = [
  'Timestamp (UTC)', 'Method / Path', 'Status', 'Cache',
  'Similarity', 'Provider (Circuit)', 'TTFT', 'Total', 'Tokens (In/Out)',
];

function RequestLogCells({ event, expanded }: { event: GatewayTelemetryEvent; expanded: boolean }) {
  return (
    <>
      <td className="whitespace-nowrap px-3 py-1 text-[#545b64]">
        <span className="inline-flex items-center gap-1.5">
          {expanded ? <ChevronDown className="h-3.5 w-3.5 text-[#16191f]" /> : <ChevronRight className="h-3.5 w-3.5 text-[#545b64]" />}
          {formatUtcTime(event.timestamp)}
        </span>
      </td>
      <td className="whitespace-nowrap px-3 py-1 text-[#16191f]"><span className="mr-1.5 font-semibold text-[#037f0c]">POST</span>/v1/chat/completions</td>
      <td className="whitespace-nowrap px-3 py-1"><HttpStatusBadge statusCode={event.statusCode} /></td>
      <td className="whitespace-nowrap px-3 py-1"><CacheStatusBadge status={event.cacheStatus} /></td>
      <td className="whitespace-nowrap px-3 py-1 text-[#16191f]">{event.cacheSimilarity !== null ? event.cacheSimilarity.toFixed(4) : '—'}</td>
      <td className="whitespace-nowrap px-3 py-1 text-[#16191f]">
        <span className="mr-1.5">{event.provider ?? 'pgvector-cache'}</span>
        {event.circuitState && <CircuitStateBadge state={event.circuitState} />}
      </td>
      <td className="whitespace-nowrap px-3 py-1 text-right text-[#16191f]">{formatMs(event.ttftMs)}</td>
      <td className="whitespace-nowrap px-3 py-1 text-right text-[#545b64]">{formatMs(event.totalLatencyMs)}</td>
      <td className="whitespace-nowrap px-3 py-1 text-right text-[#16191f]">{event.promptTokens}/{event.completionTokens}</td>
    </>
  );
}

function RequestLogRow({ event, expanded, onToggle }: { event: GatewayTelemetryEvent; expanded: boolean; onToggle: () => void }) {
  return (
    <Fragment>
      <tr onClick={onToggle} className="h-[32px] cursor-pointer border-b border-[#eaeded] bg-white font-mono text-[12px] hover:bg-[#fafafa]">
        <RequestLogCells event={event} expanded={expanded} />
      </tr>
      {expanded && <RequestDetailDrawer event={event} />}
    </Fragment>
  );
}

function LogTableHead() {
  return (
    <thead className="sticky top-0 z-10 border-b border-[#d5dbdb] bg-[#fafafa]">
      <tr>
        {HEADERS.map((h, i) => (
          <th key={h} className={`whitespace-nowrap px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#545b64] ${i >= 6 ? 'text-right' : 'text-left'}`}>
            {h}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export function RequestLogTable({ events }: { events: readonly GatewayTelemetryEvent[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  if (events.length === 0) {
    return (
      <div className="aws-panel px-4 py-8 text-center text-[13px] text-[#545b64]">
        No telemetry events captured yet. Toggle <strong className="text-[#16191f]">Demo Traffic</strong> or click <strong className="text-[#16191f]">Run Burst</strong> to stream live gateway requests.
      </div>
    );
  }
  return (
    <div className="aws-panel overflow-hidden">
      <div className="max-h-[540px] overflow-auto">
        <table className="w-full border-collapse text-left">
          <LogTableHead />
          <tbody>
            {events.map((evt) => (
              <RequestLogRow key={evt.requestId} event={evt} expanded={expandedId === evt.requestId} onToggle={() => setExpandedId((cur) => (cur === evt.requestId ? null : evt.requestId))} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
