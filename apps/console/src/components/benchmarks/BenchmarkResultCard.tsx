import type { BenchmarkReport, BenchmarkSweepPoint } from '@fluxgate/shared';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMs } from '../common/formatters.js';
import { MetricCard } from '../common/MetricCard.js';

const TICK_STYLE = { fontSize: 11, fontFamily: 'JetBrains Mono, monospace', fill: '#545b64' };
const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  borderColor: '#d5dbdb',
  borderRadius: '2px',
  fontSize: '12px',
  fontFamily: 'JetBrains Mono, monospace',
  color: '#16191f',
};

function SweepChart({ points }: { points: readonly BenchmarkSweepPoint[] }) {
  return (
    <div className="h-52 w-full rounded-[2px] border border-[#d5dbdb] bg-white p-3">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={[...points]}>
          <CartesianGrid vertical={false} stroke="#eaeded" />
          <XAxis dataKey="threshold" stroke="#545b64" tick={TICK_STYLE} />
          <YAxis stroke="#545b64" tick={TICK_STYLE} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
          <Line type="monotone" dataKey="hitRate" stroke="#037f0c" strokeWidth={2} dot={{ r: 2 }} name="Cache Hit Rate" isAnimationActive={false} />
          <Line type="monotone" dataKey="falsePositiveRate" stroke="#d13212" strokeWidth={2} dot={{ r: 2 }} name="False Positive Rate" isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BenchmarkResultCard({ report }: { report: BenchmarkReport }) {
  return (
    <div className="space-y-3 rounded-[2px] border border-[#d5dbdb] bg-[#fafafa] p-4 font-mono text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eaeded] pb-2">
        <span className="text-[13px] font-bold text-[#16191f]">{report.scenario}</span>
        <span className="text-[#037f0c]">{formatMs(report.durationMs)} · ok={report.succeededRequests} · 429={report.rejected429Requests}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard label="p50 Latency" value={formatMs(report.p50LatencyMs)} />
        <MetricCard label="p95 Latency" value={formatMs(report.p95LatencyMs)} />
        <MetricCard label="p99 Latency" value={formatMs(report.p99LatencyMs)} tone="text-[#8d6605]" />
        <MetricCard label="Overshoot" value={report.overshootCount} tone="text-[#d13212]" />
      </div>
      {report.sweepPoints && report.sweepPoints.length > 0 && <SweepChart points={report.sweepPoints} />}
      <ul className="space-y-1 text-[#545b64]">{report.notes.map((n) => <li key={n}>• {n}</li>)}</ul>
    </div>
  );
}
