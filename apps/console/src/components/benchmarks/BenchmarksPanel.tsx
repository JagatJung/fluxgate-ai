import { useMutation } from '@tanstack/react-query';
import type { BenchmarkReport, BenchmarkScenario } from '@fluxgate/shared';
import { Play } from 'lucide-react';
import { runGatewayBenchmark } from '../../api/gateway-controls.api.js';
import { PanelSection } from '../common/PanelSection.js';
import { BenchmarkResultCard } from './BenchmarkResultCard.js';

const SCENARIOS: ReadonlyArray<{ id: BenchmarkScenario; title: string }> = [
  { id: 'gcra_vs_fixed_window', title: 'GCRA vs Fixed-Window Burst' },
  { id: 'semantic_cache_hit_rate', title: 'Semantic Cache Precision Sweep' },
  { id: 'circuit_breaker_failover', title: 'Circuit-Breaker Failover' },
];

export function BenchmarksPanel() {
  const runMutation = useMutation<BenchmarkReport, Error, BenchmarkScenario>({
    mutationFn: (scenario) => runGatewayBenchmark({ scenario, totalRequests: 60 }),
  });

  return (
    <PanelSection title="Empirical Benchmarks Runner" subtitle="Execute gateway benchmark scenarios and inspect p50/p95/p99 latency & overshoot tables">
      <div className="flex flex-wrap gap-2">
        {SCENARIOS.map((sc) => (
          <button key={sc.id} type="button" disabled={runMutation.isPending} onClick={() => runMutation.mutate(sc.id)} className="aws-btn-secondary">
            <Play className="h-3.5 w-3.5 text-[#ec7211]" /><span>{sc.title}</span>
          </button>
        ))}
      </div>
      {runMutation.error && <p className="rounded-[2px] border border-[#d13212] bg-[#fdf3f1] px-3 py-2 font-mono text-[12px] text-[#d13212]">{runMutation.error.message}</p>}
      {runMutation.data && <BenchmarkResultCard report={runMutation.data} />}
    </PanelSection>
  );
}
