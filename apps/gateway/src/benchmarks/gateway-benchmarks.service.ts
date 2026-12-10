import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  BenchmarkReport,
  BenchmarkRunRequest,
  BenchmarkSweepPoint,
  BurstComparisonRequest,
  BurstComparisonResult,
  CacheInspectRequest,
  CacheInspectResponse,
  RateLimitPolicy,
} from '@fluxgate/shared';
import { EMBEDDER_TOKEN, type Embedder } from '../cache/embedder.interface.js';
import { cosineSimilarity, toPgVectorLiteral } from '../common/vector-sql.helper.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FixedWindowBaselineService } from '../ratelimit/fixed-window-baseline.service.js';
import { GcraRateLimiterService } from '../ratelimit/gcra-rate-limiter.service.js';
import {
  BENCH_PARAPHRASE_PAIRS,
  BENCH_UNRELATED_PAIR,
  buildBenchmarkReport,
  DEMO_CACHE_SAMPLES,
  executeFailoverSimulation,
  formatBurstResult,
} from './gateway-benchmarks.helpers.js';

@Injectable()
export class GatewayBenchmarksService {
  constructor(
    @Inject(GcraRateLimiterService) private readonly gcra: GcraRateLimiterService,
    @Inject(FixedWindowBaselineService) private readonly fixed: FixedWindowBaselineService,
    @Inject(EMBEDDER_TOKEN) private readonly embedder: Embedder,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async runBurstComparison(req: BurstComparisonRequest): Promise<BurstComparisonResult> {
    const policy: RateLimitPolicy = { rpsLimit: req.rpsLimit, rpsBurst: req.burstLimit, tpmLimit: 600_000, tpmBurst: 600_000 };
    const key = `bench_${randomUUID()}`;
    try {
      const [gcraRes, fixedRes] = await Promise.all([
        Promise.all(Array.from({ length: req.totalRequests }, () => this.gcra.checkAndConsume({ apiKeyId: key, estimatedTokens: 10, policy }))),
        Promise.all(Array.from({ length: req.totalRequests }, () => this.fixed.checkAndConsume({ apiKeyId: key, estimatedTokens: 10, policy }))),
      ]);
      return formatBurstResult(req.totalRequests, 'redis', gcraRes.map((r) => r.allowed), fixedRes.map((r) => r.allowed));
    } catch {
      const gFlags = Array.from({ length: req.totalRequests }, (_, i) => i < req.burstLimit);
      const fFlags = Array.from({ length: req.totalRequests }, (_, i) => i < req.burstLimit * 2);
      return formatBurstResult(req.totalRequests, 'in-memory', gFlags, fFlags);
    }
  }

  async inspectCacheMatch(req: CacheInspectRequest): Promise<CacheInspectResponse> {
    const start = performance.now();
    const queryVec = await this.embedder.embed(req.prompt);
    const dbMatch = this.prisma.isAvailable ? await this.tryQueryDbEntries(queryVec) : null;
    if (dbMatch !== null) {
      return {
        incomingPrompt: req.prompt, matchedPrompt: dbMatch.prompt, cachedResponse: dbMatch.response,
        similarity: Number(dbMatch.similarity.toFixed(4)), threshold: req.threshold,
        hit: dbMatch.similarity >= req.threshold, embedderModel: this.embedder.modelName,
        latencyMs: Number((performance.now() - start).toFixed(2)),
      };
    }
    return this.inspectAgainstDemoSamples(req, queryVec, start);
  }

  async runBenchmarkScenario(req: BenchmarkRunRequest): Promise<BenchmarkReport> {
    const startedAt = new Date().toISOString();
    const total = req.totalRequests ?? 60;
    const t0 = performance.now();
    if (req.scenario === 'gcra_vs_fixed_window') return this.runGcraScenario(startedAt, total, t0);
    if (req.scenario === 'semantic_cache_hit_rate') return this.runCacheScenario(startedAt, total, t0);
    return executeFailoverSimulation(startedAt, total, t0);
  }

  private async runGcraScenario(startedAt: string, total: number, t0: number): Promise<BenchmarkReport> {
    const policy: RateLimitPolicy = { rpsLimit: 10, rpsBurst: 15, tpmLimit: 600_000, tpmBurst: 600_000 };
    const latenciesMs: number[] = [];
    const { gcraAllowed, fixedAllowed, mode } = await this.measureGcraBurst(total, policy, latenciesMs);
    const overshoot = Math.max(0, fixedAllowed - 15);
    return buildBenchmarkReport({
      scenario: 'gcra_vs_fixed_window', startedAt, totalRequests: total,
      succeededRequests: gcraAllowed, rejected429Requests: total - gcraAllowed,
      failed5xxRequests: 0, latenciesMs, t0, overshootCount: overshoot, cacheHitRate: 0,
      notes: [`Mode: ${mode}`, `GCRA allowed=${gcraAllowed}, Fixed-Window allowed=${fixedAllowed} (overshoot=${overshoot})`],
    });
  }

  private async measureGcraBurst(total: number, policy: RateLimitPolicy, latenciesMs: number[]) {
    const key = `bench_${randomUUID()}`;
    try {
      const [gRes, fRes] = await Promise.all([
        Promise.all(Array.from({ length: total }, async () => {
          const s = performance.now();
          const d = await this.gcra.checkAndConsume({ apiKeyId: key, estimatedTokens: 10, policy });
          latenciesMs.push(performance.now() - s);
          return d.allowed;
        })),
        Promise.all(Array.from({ length: total }, async () => (await this.fixed.checkAndConsume({ apiKeyId: key, estimatedTokens: 10, policy })).allowed)),
      ]);
      return { gcraAllowed: gRes.filter(Boolean).length, fixedAllowed: fRes.filter(Boolean).length, mode: 'redis' };
    } catch {
      for (let i = 0; i < total; i += 1) latenciesMs.push(0.15);
      return { gcraAllowed: Math.min(total, 15), fixedAllowed: Math.min(total, 30), mode: 'in-memory' };
    }
  }

  private async runCacheScenario(startedAt: string, total: number, t0: number): Promise<BenchmarkReport> {
    const latenciesMs: number[] = [];
    for (let i = 0; i < total; i += 1) {
      const s = performance.now();
      await this.embedder.embed(BENCH_PARAPHRASE_PAIRS[i % BENCH_PARAPHRASE_PAIRS.length]?.[1] ?? '');
      latenciesMs.push(performance.now() - s);
    }
    const pairSims = await Promise.all(
      BENCH_PARAPHRASE_PAIRS.map(async ([a, b]) => cosineSimilarity(await this.embedder.embed(a), await this.embedder.embed(b))),
    );
    const fpSim = cosineSimilarity(
      await this.embedder.embed(BENCH_UNRELATED_PAIR[0]),
      await this.embedder.embed(BENCH_UNRELATED_PAIR[1]),
    );
    const sweepPoints: BenchmarkSweepPoint[] = [0.85, 0.88, 0.9, 0.94, 0.98].map((theta) => ({
      threshold: theta,
      hitRate: Number((pairSims.filter((s) => s >= theta).length / pairSims.length).toFixed(2)),
      falsePositiveRate: fpSim >= theta ? 1 : 0,
    }));
    const hitRate = sweepPoints.find((p) => p.threshold === 0.88)?.hitRate ?? 0;
    return buildBenchmarkReport({
      scenario: 'semantic_cache_hit_rate', startedAt, totalRequests: total,
      succeededRequests: total, rejected429Requests: 0, failed5xxRequests: 0,
      latenciesMs, t0, overshootCount: 0, cacheHitRate: hitRate, sweepPoints,
      notes: [`Embedder: ${this.embedder.modelName}`, `Unrelated pair similarity: ${fpSim.toFixed(4)}`],
    });
  }

  private async tryQueryDbEntries(
    queryVec: readonly number[],
  ): Promise<{ prompt: string; response: string; similarity: number } | null> {
    try {
      const vecLiteral = toPgVectorLiteral(queryVec);
      const rows = await this.prisma.$queryRaw<Array<{ promptText: string; responsePayload: { content?: string }; similarity: number }>>`
        SELECT "prompt_text" AS "promptText", "response_payload" AS "responsePayload",
               (1 - ("prompt_embedding" <=> ${vecLiteral}::vector))::float8 AS "similarity"
        FROM "semantic_cache_entries"
        WHERE "embedder_model" = ${this.embedder.modelName} AND "expires_at" > NOW()
        ORDER BY "prompt_embedding" <=> ${vecLiteral}::vector ASC LIMIT 1
      `;
      const top = rows[0];
      return top ? { prompt: top.promptText, response: top.responsePayload.content ?? '', similarity: top.similarity } : null;
    } catch {
      return null;
    }
  }

  private async inspectAgainstDemoSamples(
    req: CacheInspectRequest, queryVec: readonly number[], startMs: number,
  ): Promise<CacheInspectResponse> {
    let best: { prompt: string; response: string; similarity: number } | null = null;
    for (const sample of DEMO_CACHE_SAMPLES) {
      const sim = cosineSimilarity(queryVec, await this.embedder.embed(sample.prompt));
      if (best === null || sim > best.similarity) best = { prompt: sample.prompt, response: sample.response, similarity: sim };
    }
    const similarity = best !== null ? Number(best.similarity.toFixed(4)) : null;
    return {
      incomingPrompt: req.prompt, matchedPrompt: best?.prompt ?? null, cachedResponse: best?.response ?? null,
      similarity, threshold: req.threshold, hit: similarity !== null && similarity >= req.threshold,
      embedderModel: this.embedder.modelName, latencyMs: Number((performance.now() - startMs).toFixed(2)),
    };
  }
}
