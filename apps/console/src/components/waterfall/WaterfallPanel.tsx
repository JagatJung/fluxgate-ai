import type { GatewayTelemetryEvent } from '@fluxgate/shared';
import { RequestLogTable } from './RequestLogTable.js';

interface WaterfallPanelProps {
  events: readonly GatewayTelemetryEvent[];
}

export function WaterfallPanel({ events }: WaterfallPanelProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[14px] font-bold text-[#16191f]">CloudWatch Live Request Stream</h2>
          <p className="text-[12px] text-[#545b64]">
            200-event ring buffer over <code className="font-mono text-[#16191f]">/v1/telemetry/stream</code>. Click any row to inspect phase timing.
          </p>
        </div>
        <span className="font-mono text-[12px] text-[#545b64]">
          Showing {events.length} / 200 events
        </span>
      </div>
      <RequestLogTable events={events} />
    </section>
  );
}
