import type { BenchmarkReport, BenchmarkSweepPoint } from '@fluxgate/shared';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMs } from '../common/formatters.js';
import { MetricCard } from '../common/MetricCard.js';

function SweepChart({ points }: { points: readonly BenchmarkSweepPoint[] }) {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={[...points]}>
          <XAxis dataKey="threshold" stroke="#a1a1aa" />
          <YAxis stroke="#a1a1aa" />
          <Tooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#3f3f46' }} />
          <Line type="monotone" dataKey="hitRate" stroke="#10b981" name="Hit Rate" />
          <Line type="monotone" dataKey="falsePositiveRate" stroke="#f43f5e" name="FP Rate" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BenchmarkResultCard({ report }: { report: BenchmarkReport }) {
  return (
    <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-4 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-zinc-100">{report.scenario}</span>
        <span className="text-emerald-400">{formatMs(report.durationMs)} · ok={report.succeededRequests} · 429={report.rejected429Requests}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MetricCard label="p50 Latency" value={formatMs(report.p50LatencyMs)} />
        <MetricCard label="p95 Latency" value={formatMs(report.p95LatencyMs)} />
        <MetricCard label="p99 Latency" value={formatMs(report.p99LatencyMs)} tone="text-amber-300" />
        <MetricCard label="Overshoot" value={report.overshootCount} tone="text-rose-400" />
      </div>
      {report.sweepPoints && report.sweepPoints.length > 0 && <SweepChart points={report.sweepPoints} />}
      <ul className="space-y-1 text-zinc-400">
        {report.notes.map((n) => <li key={n}>• {n}</li>)}
      </ul>
    </div>
  );
}
