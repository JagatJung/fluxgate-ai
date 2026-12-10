import { pathToFileURL } from 'node:url';
import type { BenchmarkReport, BenchmarkSweepPoint } from '@fluxgate/shared';
import { cosineSimilarity, HashEmbedder } from '../apps/gateway/src/cache/hash-embedder.service.js';
import { toPgVectorLiteral } from '../apps/gateway/src/common/vector-sql.helper.js';
import { PrismaService } from '../apps/gateway/src/prisma/prisma.service.js';
import { summarizeLatencies, writeBenchmarkArtifact } from './stats.js';

const PARAPHRASE_PAIRS = [
  ['Explain how GCRA rate limiting works in Redis', 'Explain how GCRA rate limiting works with Redis'],
  ['What is pgvector HNSW indexing used for?', 'What is pgvector HNSW indexing used in'],
  ['How does circuit breaker failover recover in FluxGate?', 'How does circuit breaker failover recover inside FluxGate?'],
];

const UNRELATED_PAIR = [
  'Explain how GCRA rate limiting works in Redis',
  'Bake crispy sourdough bread with rosemary and sea salt',
];

async function tryLivePgvectorLatency(queryVec: readonly number[], embedderModel: string): Promise<number[] | null> {
  if (!process.env['DATABASE_URL']) return null;
  const prisma = new PrismaService();
  try {
    await prisma.onModuleInit();
    if (!prisma.isAvailable) return null;
    const vecLiteral = toPgVectorLiteral(queryVec);
    const latencies: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const s = performance.now();
      await prisma.$queryRaw`
        SELECT "id" FROM "semantic_cache_entries"
        WHERE "embedder_model" = ${embedderModel} AND "expires_at" > NOW()
        ORDER BY "prompt_embedding" <=> ${vecLiteral}::vector ASC LIMIT 1
      `;
      latencies.push(performance.now() - s);
    }
    return latencies;
  } catch {
    return null;
  } finally {
    await prisma.onModuleDestroy().catch(() => undefined);
  }
}

async function runInProcessScan(embedder: HashEmbedder, queryVec: readonly number[]): Promise<number[]> {
  const base = await embedder.embed('Synthetic corpus anchor vector for semantic cache benchmark');
  const corpus: number[][] = [];
  for (let i = 0; i < 10_000; i += 1) {
    const copy = [...base];
    const slot = i % 768;
    copy[slot] = ((copy[slot] ?? 0) + 0.05) * (i % 2 === 0 ? 1 : -1);
    corpus.push(copy);
  }
  const anchor = PARAPHRASE_PAIRS[0]?.[0];
  if (anchor !== undefined) corpus[corpus.length - 1] = await embedder.embed(anchor);
  const latencies: number[] = [];
  for (let run = 0; run < 20; run += 1) {
    const s = performance.now();
    let best = -1;
    for (let i = 0; i < corpus.length; i += 1) {
      const sim = cosineSimilarity(queryVec, corpus[i] ?? []);
      if (sim > best) best = sim;
    }
    latencies.push(performance.now() - s);
  }
  return latencies;
}

async function runPrecisionSweep(embedder: HashEmbedder): Promise<BenchmarkSweepPoint[]> {
  const thresholds = [0.85, 0.88, 0.9, 0.94, 0.98];
  const pairSims = await Promise.all(
    PARAPHRASE_PAIRS.map(async ([a, b]) => cosineSimilarity(await embedder.embed(a ?? ''), await embedder.embed(b ?? ''))),
  );
  const fpSim = cosineSimilarity(await embedder.embed(UNRELATED_PAIR[0] ?? ''), await embedder.embed(UNRELATED_PAIR[1] ?? ''));
  return thresholds.map((theta) => ({
    threshold: theta,
    hitRate: Number((pairSims.filter((s) => s >= theta).length / pairSims.length).toFixed(2)),
    falsePositiveRate: fpSim >= theta ? 1 : 0,
  }));
}

export async function runCacheBenchmark(): Promise<BenchmarkReport> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const embedder = new HashEmbedder();
  const queryVec = await embedder.embed(PARAPHRASE_PAIRS[0]?.[1] ?? '');
  const liveLatencies = await tryLivePgvectorLatency(queryVec, embedder.modelName);
  const latencies = liveLatencies ?? (await runInProcessScan(embedder, queryVec));
  const modeLabel = liveLatencies !== null ? 'live pgvector HNSW query' : '10,000 x 768-dim in-process scan (Postgres offline)';
  const sweepPoints = await runPrecisionSweep(embedder);
  const stats = summarizeLatencies(latencies);
  const hitAt090 = sweepPoints.find((p) => p.threshold === 0.9)?.hitRate ?? 0;
  const report: BenchmarkReport = {
    scenario: 'semantic_cache_hit_rate', startedAt, finishedAt: new Date().toISOString(),
    durationMs: Number((performance.now() - t0).toFixed(2)), totalRequests: 20,
    succeededRequests: 20, rejected429Requests: 0, failed5xxRequests: 0,
    p50LatencyMs: stats.p50, p95LatencyMs: stats.p95, p99LatencyMs: stats.p99,
    avgTtftMs: stats.avg, cacheHitRate: hitAt090, overshootCount: 0, sweepPoints,
    notes: [`Mode: ${modeLabel}`, `Embedder: ${embedder.modelName}`],
  };
  await writeBenchmarkArtifact(
    report,
    ['Threshold (theta)', 'Hit Rate', 'False Positive Rate'],
    sweepPoints.map((p) => [p.threshold.toFixed(2), `${(p.hitRate * 100).toFixed(0)}%`, `${(p.falsePositiveRate * 100).toFixed(0)}%`]),
  );
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runCacheBenchmark().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e); process.exit(1); });
}
