import type { GatewayTelemetryEvent } from '@fluxgate/shared';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { formatMs, formatTime } from '../common/formatters.js';
import { CacheStatusLabel, HttpStatusBadge } from '../common/StatusBadge.js';
import { WaterfallDetail } from './WaterfallDetail.js';

interface WaterfallRowProps {
  event: GatewayTelemetryEvent;
  expanded: boolean;
  onToggle: () => void;
}

export function WaterfallRow({ event, expanded, onToggle }: WaterfallRowProps) {
  return (
    <div className="border-b border-zinc-800/70 last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        className="grid w-full grid-cols-12 items-center gap-2 px-4 py-2.5 text-left font-mono text-xs transition hover:bg-zinc-900/70"
      >
        <span className="col-span-1 text-zinc-500">
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
        <span className="col-span-2 truncate text-zinc-400">{formatTime(event.timestamp)}</span>
        <span className="col-span-2"><HttpStatusBadge statusCode={event.statusCode} /></span>
        <span className="col-span-2 truncate text-zinc-200">{event.provider ?? 'pgvector-cache'}</span>
        <span className="col-span-2"><CacheStatusLabel status={event.cacheStatus} similarity={event.cacheSimilarity} /></span>
        <span className="col-span-2 text-right text-zinc-200">{formatMs(event.ttftMs)} TTFT</span>
        <span className="col-span-1 text-right text-zinc-400">{event.totalTokens}t</span>
      </button>
      {expanded && <WaterfallDetail event={event} />}
    </div>
  );
}
