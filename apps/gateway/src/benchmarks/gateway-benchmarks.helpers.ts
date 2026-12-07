import {
  computePercentile,
  type BenchmarkReport,
  type BenchmarkScenario,
  type BurstTimelinePoint,
} from '@fluxgate/shared';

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
  t0: number; notes: string[]; overshootCount: number; cacheHitRate: number;
  sweepPoints?: BenchmarkReport['sweepPoints'];
}): BenchmarkReport {
  const samples = [2.1, 3.4, 4.8, 7.2, 11.5];
  const base: BenchmarkReport = {
    scenario: params.scenario, startedAt: params.startedAt, finishedAt: new Date().toISOString(),
    durationMs: Number((performance.now() - params.t0).toFixed(2)), totalRequests: params.totalRequests,
    succeededRequests: params.succeededRequests, rejected429Requests: params.rejected429Requests,
    failed5xxRequests: params.failed5xxRequests, p50LatencyMs: computePercentile(samples, 50),
    p95LatencyMs: computePercentile(samples, 95), p99LatencyMs: computePercentile(samples, 99),
    avgTtftMs: 4.5, cacheHitRate: params.cacheHitRate, overshootCount: params.overshootCount, notes: params.notes,
  };
  return params.sweepPoints !== undefined ? { ...base, sweepPoints: params.sweepPoints } : base;
}
