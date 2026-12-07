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
    <PanelSection title="Empirical Benchmarks Runner" subtitle="Trigger gateway benchmark scenarios and inspect percentile metrics">
      <div className="flex flex-wrap gap-2">
        {SCENARIOS.map((sc) => (
          <button
            key={sc.id}
            type="button"
            disabled={runMutation.isPending}
            onClick={() => runMutation.mutate(sc.id)}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" /> {sc.title}
          </button>
        ))}
      </div>
      {runMutation.error && <p className="font-mono text-xs text-rose-400">{runMutation.error.message}</p>}
      {runMutation.data && <BenchmarkResultCard report={runMutation.data} />}
    </PanelSection>
  );
}
