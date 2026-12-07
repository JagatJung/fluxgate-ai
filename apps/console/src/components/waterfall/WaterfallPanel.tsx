import { useState } from 'react';
import type { GatewayTelemetryEvent } from '@fluxgate/shared';
import { Trash2 } from 'lucide-react';
import { PanelSection } from '../common/PanelSection.js';
import { WaterfallRow } from './WaterfallRow.js';

export function WaterfallPanel({ events, onClear }: { events: readonly GatewayTelemetryEvent[]; onClear: () => void }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const clearBtn = (
    <button type="button" onClick={onClear} className="inline-flex items-center gap-1.5 rounded border border-zinc-700 px-2.5 py-1 font-mono text-xs text-zinc-300 hover:bg-zinc-800">
      <Trash2 className="h-3.5 w-3.5" /> Clear ({events.length})
    </button>
  );
  return (
    <PanelSection title="Live Request & SSE Waterfall" subtitle="Ring buffer capped at 200 events · batched 100ms updates" action={clearBtn}>
      <div className="max-h-[520px] overflow-y-auto rounded border border-zinc-800 bg-zinc-950/50">
        {events.length === 0 ? (
          <p className="px-4 py-12 text-center font-mono text-xs text-zinc-500">
            Waiting for telemetry events. Toggle Interactive Demo Mode or send requests to /v1/chat/completions.
          </p>
        ) : (
          events.map((event) => (
            <WaterfallRow key={event.requestId} event={event} expanded={expandedId === event.requestId} onToggle={() => setExpandedId((cur) => (cur === event.requestId ? null : event.requestId))} />
          ))
        )}
      </div>
    </PanelSection>
  );
}
