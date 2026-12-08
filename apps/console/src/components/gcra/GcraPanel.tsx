import { useState } from 'react';
import type { BurstComparisonResult } from '@fluxgate/shared';
import { Zap } from 'lucide-react';
import { MetricCard } from '../common/MetricCard.js';
import { PanelSection } from '../common/PanelSection.js';
import { GcraBurstChart } from './GcraBurstChart.js';
import { useBurstSimulator } from './useBurstSimulator.js';

function BurstToolbar({ burstLimit, isRunning, onChangeBurst, onFire }: {
  burstLimit: number; isRunning: boolean; onChangeBurst: (v: number) => void; onFire: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <label className="font-mono text-[12px] text-[#545b64]">
        Burst Limit:
        <input type="number" min={5} max={40} value={burstLimit} onChange={(e) => onChangeBurst(Number(e.target.value) || 15)} className="ml-2 h-[30px] w-16 rounded-[2px] border border-[#d5dbdb] bg-white px-2 text-[#16191f]" />
      </label>
      <button type="button" disabled={isRunning} onClick={onFire} className="aws-btn-primary">
        <Zap className="h-3.5 w-3.5" /><span>{isRunning ? 'Firing...' : 'Fire 50 Concurrent Requests'}</span>
      </button>
    </div>
  );
}

function BurstMetrics({ data }: { data: BurstComparisonResult }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard label="GCRA Allowed (200)" value={data.gcraAllowed} tone="text-[#0073bb]" />
        <MetricCard label="GCRA Throttled (429)" value={data.gcraRejected} tone="text-[#8d6605]" />
        <MetricCard label="Fixed-Window Allowed" value={data.fixedAllowed} tone="text-[#d13212]" />
        <MetricCard label="Execution Mode" value={data.mode} />
      </div>
      <GcraBurstChart timeline={data.timeline} />
    </>
  );
}

export function GcraPanel() {
  const [burstLimit, setBurstLimit] = useState(15);
  const { data, isRunning, error, fire50Burst } = useBurstSimulator();

  return (
    <PanelSection
      title="Rate Limiting (GCRA) & Burst Simulator"
      subtitle="Atomic Redis Lua GCRA virtual-clock token bucket vs. naive Fixed-Window INCR+EXPIRE"
      action={<BurstToolbar burstLimit={burstLimit} isRunning={isRunning} onChangeBurst={setBurstLimit} onFire={() => void fire50Burst(burstLimit)} />}
    >
      {error && <p className="rounded-[2px] border border-[#d13212] bg-[#fdf3f1] px-3 py-2 font-mono text-[12px] text-[#d13212]">{error}</p>}
      {!data && !error && <p className="text-[12px] text-[#545b64]">Click <strong className="text-[#16191f]">Fire 50 Concurrent Requests</strong> to compare atomic GCRA vs. Fixed-Window overshoot.</p>}
      {data && <BurstMetrics data={data} />}
    </PanelSection>
  );
}
