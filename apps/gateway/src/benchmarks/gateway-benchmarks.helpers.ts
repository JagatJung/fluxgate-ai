import {
  computePercentile,
  type BenchmarkReport,
  type BenchmarkScenario,
  type BurstComparisonResult,
  type BurstTimelinePoint,
} from '@fluxgate/shared';
import { CircuitBreakerStateMachine } from '../providers/circuit-breaker.state-machine.js';

export const DEMO_CACHE_SAMPLES = [
  {
    prompt: 'Explain how GCRA rate limiting works in Redis',
    response: 'GCRA tracks theoretical arrival time (TAT) atomically in Redis Lua without clock drift.',
  },
  {
    prompt: 'What is pgvector HNSW indexing used for?',
    response: 'pgvector HNSW enables sub-15ms approximate cosine similarity lookups inside PostgreSQL.',
  },
];

export const BENCH_PARAPHRASE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['Explain how GCRA rate limiting works in Redis', 'Explain how GCRA rate limiting works with Redis'],
  ['What is pgvector HNSW indexing used for?', 'What is pgvector HNSW indexing used in'],
  ['How does circuit breaker failover recover in FluxGate?', 'How does circuit breaker failover recover inside FluxGate?'],
];

export const BENCH_UNRELATED_PAIR: readonly [string, string] = [
  'Explain how GCRA rate limiting works in Redis',
  'Bake crispy sourdough bread with rosemary and sea salt',
];

export function buildTimelineBuckets(
  gcraResults: readonly boolean[],
  fixedResults: readonly boolean[],
): BurstTimelinePoint[] {
  const buckets: BurstTimelinePoint[] = [];
  for (let start = 0; start < gcraResults.length; start += 10) {
    const gcraSlice = gcraResults.slice(start, start + 10);
    const fixedSlice = fixedResults.slice(start, start + 10);
    const gcraAllowed = gcraSlice.filter(Boolean).length;
    const fixedAllowed = fixedSlice.filter(Boolean).length;
    buckets.push({
      step: Math.floor(start / 10) + 1,
      label: `Req ${start + 1}-${start + gcraSlice.length}`,
      gcraAllowed,
      gcraRejected: gcraSlice.length - gcraAllowed,
      fixedAllowed,
      fixedRejected: fixedSlice.length - fixedAllowed,
    });
  }
  return buckets;
}

export function buildBenchmarkReport(params: {
  scenario: BenchmarkScenario; startedAt: string; totalRequests: number;
  succeededRequests: number; rejected429Requests: number; failed5xxRequests: number;
  latenciesMs: readonly number[]; t0: number; notes: string[];
  overshootCount: number; cacheHitRate: number; sweepPoints?: BenchmarkReport['sweepPoints'];
}): BenchmarkReport {
  const sorted = [...params.latenciesMs].sort((a, b) => a - b);
  const avg = sorted.length === 0 ? 0 : sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
  const base: BenchmarkReport = {
    scenario: params.scenario, startedAt: params.startedAt, finishedAt: new Date().toISOString(),
    durationMs: Number((performance.now() - params.t0).toFixed(2)), totalRequests: params.totalRequests,
    succeededRequests: params.succeededRequests, rejected429Requests: params.rejected429Requests,
    failed5xxRequests: params.failed5xxRequests,
    p50LatencyMs: Number(computePercentile(sorted, 50).toFixed(2)),
    p95LatencyMs: Number(computePercentile(sorted, 95).toFixed(2)),
    p99LatencyMs: Number(computePercentile(sorted, 99).toFixed(2)),
    avgTtftMs: Number(avg.toFixed(2)), cacheHitRate: params.cacheHitRate,
    overshootCount: params.overshootCount, notes: params.notes,
  };
  return params.sweepPoints !== undefined ? { ...base, sweepPoints: params.sweepPoints } : base;
}

export function executeFailoverSimulation(startedAt: string, total: number, t0: number): BenchmarkReport {
  const machine = new CircuitBreakerStateMachine('ollama', {
    failureThreshold: 3, failureWindowMs: 30_000, baseBackoffMs: 5_000, maxBackoffMs: 60_000,
  });
  const latenciesMs: number[] = [];
  let primaryErrors = 0;
  for (let i = 0; i < total; i += 1) {
    const s = performance.now();
    if (i >= 5 && machine.canAttempt()) {
      primaryErrors += 1;
      machine.recordFailure('simulated_503');
    } else if (i < 5) {
      machine.recordSuccess();
    }
    latenciesMs.push(performance.now() - s);
  }
  const finalState = machine.getSnapshot({ mode: 'none', latencyMs: 0, failureRate: 0 }).state;
  return buildBenchmarkReport({
    scenario: 'circuit_breaker_failover', startedAt, totalRequests: total,
    succeededRequests: total - primaryErrors, rejected429Requests: 0,
    failed5xxRequests: primaryErrors, latenciesMs, t0, overshootCount: 0, cacheHitRate: 0,
    notes: [`Primary errors before OPEN: ${primaryErrors} (threshold=3)`, `Final circuit state: ${finalState}`],
  });
}

export function formatBurstResult(
  totalRequests: number, mode: 'redis' | 'in-memory', gFlags: boolean[], fFlags: boolean[],
): BurstComparisonResult {
  const gcraAllowed = gFlags.filter(Boolean).length;
  const fixedAllowed = fFlags.filter(Boolean).length;
  return {
    totalRequests, mode, gcraAllowed, gcraRejected: totalRequests - gcraAllowed,
    fixedAllowed, fixedRejected: totalRequests - fixedAllowed,
    timeline: buildTimelineBuckets(gFlags, fFlags),
  };
}
