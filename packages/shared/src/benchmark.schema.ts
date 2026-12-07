import { z } from 'zod';

export const BenchmarkScenarioSchema = z.enum([
  'gcra_vs_fixed_window',
  'semantic_cache_hit_rate',
  'circuit_breaker_failover',
]);
export type BenchmarkScenario = z.infer<typeof BenchmarkScenarioSchema>;

export const BenchmarkConfigSchema = z.object({
  scenario: BenchmarkScenarioSchema,
  concurrency: z.number().int().positive(),
  totalRequests: z.number().int().positive(),
  rpsLimit: z.number().positive(),
  tpmLimit: z.number().positive(),
  burstLimit: z.number().int().positive(),
});
export type BenchmarkConfig = z.infer<typeof BenchmarkConfigSchema>;

export const BenchmarkSweepPointSchema = z.object({
  threshold: z.number().min(0).max(1),
  hitRate: z.number().min(0).max(1),
  falsePositiveRate: z.number().min(0).max(1),
});
export type BenchmarkSweepPoint = z.infer<typeof BenchmarkSweepPointSchema>;

export const BenchmarkReportSchema = z.object({
  scenario: BenchmarkScenarioSchema,
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
  durationMs: z.number().nonnegative(),
  totalRequests: z.number().int().nonnegative(),
  succeededRequests: z.number().int().nonnegative(),
  rejected429Requests: z.number().int().nonnegative(),
  failed5xxRequests: z.number().int().nonnegative(),
  p50LatencyMs: z.number().nonnegative(),
  p95LatencyMs: z.number().nonnegative(),
  p99LatencyMs: z.number().nonnegative(),
  avgTtftMs: z.number().nonnegative(),
  cacheHitRate: z.number().min(0).max(1),
  overshootCount: z.number().int().nonnegative(),
  sweepPoints: z.array(BenchmarkSweepPointSchema).optional(),
  notes: z.array(z.string()),
});
export type BenchmarkReport = z.infer<typeof BenchmarkReportSchema>;

export const BurstTimelinePointSchema = z.object({
  step: z.number().int().nonnegative(),
  label: z.string().min(1),
  gcraAllowed: z.number().int().nonnegative(),
  gcraRejected: z.number().int().nonnegative(),
  fixedAllowed: z.number().int().nonnegative(),
  fixedRejected: z.number().int().nonnegative(),
});
export type BurstTimelinePoint = z.infer<typeof BurstTimelinePointSchema>;

export const BurstComparisonRequestSchema = z.object({
  totalRequests: z.number().int().min(10).max(200).default(50),
  rpsLimit: z.number().positive().default(10),
  burstLimit: z.number().int().positive().default(15),
});
export type BurstComparisonRequest = z.infer<typeof BurstComparisonRequestSchema>;

export const BurstComparisonResultSchema = z.object({
  totalRequests: z.number().int().nonnegative(),
  mode: z.enum(['redis', 'in-memory']),
  gcraAllowed: z.number().int().nonnegative(),
  gcraRejected: z.number().int().nonnegative(),
  fixedAllowed: z.number().int().nonnegative(),
  fixedRejected: z.number().int().nonnegative(),
  timeline: z.array(BurstTimelinePointSchema),
});
export type BurstComparisonResult = z.infer<typeof BurstComparisonResultSchema>;

export const CacheInspectRequestSchema = z.object({
  prompt: z.string().min(1),
  threshold: z.number().min(0.5).max(1).default(0.94),
});
export type CacheInspectRequest = z.infer<typeof CacheInspectRequestSchema>;

export const CacheInspectResponseSchema = z.object({
  incomingPrompt: z.string().min(1),
  matchedPrompt: z.string().nullable(),
  cachedResponse: z.string().nullable(),
  similarity: z.number().min(-1).max(1).nullable(),
  threshold: z.number().min(0).max(1),
  hit: z.boolean(),
  embedderModel: z.string().min(1),
  latencyMs: z.number().nonnegative(),
});
export type CacheInspectResponse = z.infer<typeof CacheInspectResponseSchema>;

export const BenchmarkRunRequestSchema = z.object({
  scenario: BenchmarkScenarioSchema,
  concurrency: z.number().int().min(1).max(100).optional(),
  totalRequests: z.number().int().min(10).max(1000).optional(),
});
export type BenchmarkRunRequest = z.infer<typeof BenchmarkRunRequestSchema>;
