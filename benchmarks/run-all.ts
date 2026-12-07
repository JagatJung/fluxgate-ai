import { runCacheBenchmark } from './bench-cache.js';
import { runFailoverBenchmark } from './bench-failover.js';
import { runGcraBenchmark } from './bench-gcra.js';

async function main(): Promise<void> {
  const reports = [
    await runGcraBenchmark(),
    await runCacheBenchmark(),
    await runFailoverBenchmark(),
  ];
  for (const r of reports) {
    console.log(
      `[${r.scenario}] total=${r.totalRequests} ok=${r.succeededRequests} p50=${r.p50LatencyMs}ms p95=${r.p95LatencyMs}ms p99=${r.p99LatencyMs}ms`,
    );
  }
}

main().catch((err: unknown) => {
  console.error('Benchmark suite failed:', err);
  process.exit(1);
});
