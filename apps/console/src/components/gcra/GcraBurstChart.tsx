import type { BurstTimelinePoint } from '@fluxgate/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export function GcraBurstChart({ timeline }: { timeline: readonly BurstTimelinePoint[] }) {
  const data = timeline.map((p) => ({ ...p }));
  return (
    <div className="h-72 w-full rounded-md border border-zinc-800 bg-zinc-950/60 p-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
          <XAxis dataKey="label" stroke="#a1a1aa" tick={{ fontSize: 11 }} />
          <YAxis stroke="#a1a1aa" tick={{ fontSize: 11 }} />
          <Tooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#3f3f46', fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="gcraAllowed" name="GCRA Allowed (200)" fill="#10b981" radius={[3, 3, 0, 0]} />
          <Bar dataKey="gcraRejected" name="GCRA Throttled (429)" fill="#f43f5e" radius={[3, 3, 0, 0]} />
          <Bar dataKey="fixedAllowed" name="Fixed-Window Allowed" fill="#f59e0b" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
