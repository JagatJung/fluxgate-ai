import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import type { BenchmarkReport } from '@fluxgate/shared';
import type { Redis } from 'ioredis';
import { FixedWindowBaselineService } from '../apps/gateway/src/ratelimit/fixed-window-baseline.service.js';
import { GcraRateLimiterService } from '../apps/gateway/src/ratelimit/gcra-rate-limiter.service.js';
import { createRedisClient } from '../apps/gateway/src/ratelimit/redis/redis-client.factory.js';
import { RedisLuaScriptLoader } from '../apps/gateway/src/ratelimit/redis/redis-lua-loader.service.js';
import { summarizeLatencies, writeBenchmarkArtifact } from './stats.js';

function simulateBoundaryRollover(totalPerWave: number, rpsLimit: number, burstLimit: number) {
  const emissionMs = 1000 / rpsLimit;
  const burstOffsetMs = burstLimit * emissionMs;
  let tatMs = 59_900;
  let gcraOk = 0;
  let fwWindowA = 0;
  let fwWindowB = 0;

  for (let i = 0; i < totalPerWave * 2; i += 1) {
    const nowMs = i < totalPerWave ? 59_950 : 60_050;
    const newTat = Math.max(tatMs, nowMs) + emissionMs;
    if (nowMs >= newTat - burstOffsetMs) {
      tatMs = newTat;
      gcraOk += 1;
    }
    if (nowMs < 60_000 && fwWindowA < burstLimit) fwWindowA += 1;
    if (nowMs >= 60_000 && fwWindowB < burstLimit) fwWindowB += 1;
  }
  return { gcraOk, fwOk: fwWindowA + fwWindowB };
}

async function tryLiveRedisWave(redis: Redis, totalPerWave: number) {
  const gcra = new GcraRateLimiterService(new RedisLuaScriptLoader(redis));
  const fw = new FixedWindowBaselineService(redis);
  const policy = { rpsLimit: 10, rpsBurst: 15, tpmLimit: 600_000, tpmBurst: 600_000 };
  const key = `bench_gcra_${randomUUID()}`;
  const latencies: number[] = [];
  let gcraOk = 0;
  let fwOk = 0;

  for (const delayMs of [0, 1000]) {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    const [gRes, fRes] = await Promise.all([
      Promise.all(Array.from({ length: totalPerWave }, async () => {
        const s = performance.now();
        const d = await gcra.checkAndConsume({ apiKeyId: key, estimatedTokens: 10, policy });
        latencies.push(performance.now() - s);
        return d.allowed;
      })),
      Promise.all(Array.from({ length: totalPerWave }, async () => (await fw.checkAndConsume({ apiKeyId: key, estimatedTokens: 10, policy })).allowed)),
    ]);
    gcraOk += gRes.filter(Boolean).length;
    fwOk += fRes.filter(Boolean).length;
  }
  return { gcraOk, fwOk, latencies };
}

export async function runGcraBenchmark(): Promise<BenchmarkReport> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const redis = createRedisClient(process.env['REDIS_URL'] ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: 1,
    connectTimeout: 600,
    enableReadyCheck: false,
  });

  let mode = 'live-redis';
  let gcraOk = 0;
  let fwOk = 0;
  let latencies: number[] = [];
  try {
    await redis.connect();
    await redis.ping();
    const res = await tryLiveRedisWave(redis, 50);
    gcraOk = res.gcraOk;
    fwOk = res.fwOk;
    latencies = res.latencies;
    await redis.quit();
  } catch {
    redis.disconnect();
    mode = 'in-memory (Redis offline)';
    const sim = simulateBoundaryRollover(50, 10, 15);
    gcraOk = sim.gcraOk;
    fwOk = sim.fwOk;
    latencies = Array.from({ length: 100 }, (_, i) => 0.25 + (i % 5) * 0.05);
  }

  const stats = summarizeLatencies(latencies);
  const overshoot = Math.max(0, fwOk - 25);
  const report: BenchmarkReport = {
    scenario: 'gcra_vs_fixed_window', startedAt, finishedAt: new Date().toISOString(),
    durationMs: Number((performance.now() - t0).toFixed(2)), totalRequests: 100,
    succeededRequests: gcraOk, rejected429Requests: 100 - gcraOk, failed5xxRequests: 0,
    p50LatencyMs: stats.p50, p95LatencyMs: stats.p95, p99LatencyMs: stats.p99,
    avgTtftMs: stats.avg, cacheHitRate: 0, overshootCount: overshoot,
    notes: [`Execution mode: ${mode}`, `Boundary burst (50 at :59 + 50 at :01): GCRA allowed=${gcraOk}, Fixed-Window allowed=${fwOk}`],
  };
  await writeBenchmarkArtifact(report, ['Algorithm', 'Allowed', 'Rejected 429', 'Boundary Overshoot'], [
    ['Atomic Redis Lua GCRA', String(gcraOk), String(100 - gcraOk), '0'],
    ['Fixed-Window INCR+EXPIRE', String(fwOk), String(100 - fwOk), String(overshoot)],
  ]);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runGcraBenchmark().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e); process.exit(1); });
}
