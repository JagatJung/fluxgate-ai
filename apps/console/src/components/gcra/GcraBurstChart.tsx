import type { BurstTimelinePoint } from '@fluxgate/shared';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const TICK_STYLE = { fontSize: 11, fontFamily: 'JetBrains Mono, monospace', fill: '#545b64' };
const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  borderColor: '#d5dbdb',
  borderRadius: '2px',
  fontSize: '12px',
  fontFamily: 'JetBrains Mono, monospace',
  color: '#16191f',
};

export function GcraBurstChart({ timeline }: { timeline: readonly BurstTimelinePoint[] }) {
  return (
    <div className="h-72 w-full rounded-[2px] border border-[#d5dbdb] bg-white p-3">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={timeline.map((p) => ({ ...p }))}>
          <CartesianGrid vertical={false} stroke="#eaeded" />
          <XAxis dataKey="label" stroke="#545b64" tick={TICK_STYLE} />
          <YAxis stroke="#545b64" tick={TICK_STYLE} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
          <Line type="monotone" dataKey="gcraAllowed" name="GCRA Allowed (200)" stroke="#0073bb" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
          <Line type="monotone" dataKey="fixedAllowed" name="Fixed-Window Allowed" stroke="#d13212" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
          <Line type="monotone" dataKey="gcraRejected" name="GCRA Throttled (429)" stroke="#8d6605" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
