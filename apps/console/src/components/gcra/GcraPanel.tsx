import { useState } from 'react';
import { Zap } from 'lucide-react';
import { MetricCard } from '../common/MetricCard.js';
import { PanelSection } from '../common/PanelSection.js';
import { GcraBurstChart } from './GcraBurstChart.js';
import { useBurstSimulator } from './useBurstSimulator.js';

function BurstToolbar({
  burstLimit, isRunning, onChangeBurst, onFire,
}: { burstLimit: number; isRunning: boolean; onChangeBurst: (v: number) => void; onFire: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <label className="font-mono text-xs text-zinc-300">
        Burst:
        <input type="number" min={5} max={40} value={burstLimit} onChange={(e) => onChangeBurst(Number(e.target.value) || 15)} className="ml-2 w-16 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100" />
      </label>
      <button type="button" disabled={isRunning} onClick={onFire} className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50">
        <Zap className="h-3.5 w-3.5" /> {isRunning ? 'Firing...' : 'Fire 50 Concurrent Requests'}
      </button>
    </div>
  );
}

export function GcraPanel() {
  const [burstLimit, setBurstLimit] = useState(15);
  const { data, isRunning, error, fire50Burst } = useBurstSimulator();

  return (
    <PanelSection
      title="GCRA Visualizer & Burst Simulator"
      subtitle="Atomic Redis Lua GCRA vs. naive Fixed-Window INCR+EXPIRE"
      action={<BurstToolbar burstLimit={burstLimit} isRunning={isRunning} onChangeBurst={setBurstLimit} onFire={() => fire50Burst(burstLimit)} />}
    >
      {error && <p className="font-mono text-xs text-rose-400">{error}</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard label="GCRA Allowed (200)" value={data.gcraAllowed} tone="text-emerald-400" />
            <MetricCard label="GCRA Throttled (429)" value={data.gcraRejected} tone="text-rose-400" />
            <MetricCard label="Fixed-Window Allowed" value={data.fixedAllowed} tone="text-amber-400" />
            <MetricCard label="Execution Mode" value={data.mode} tone="text-zinc-200" />
          </div>
          <GcraBurstChart timeline={data.timeline} />
        </>
      )}
    </PanelSection>
  );
}
