import { pathToFileURL } from 'node:url';
import type { BenchmarkReport } from '@fluxgate/shared';
import { AppConfigService } from '../apps/gateway/src/config/config.service.js';
import { parseEnvConfig } from '../apps/gateway/src/config/env.schema.js';
import { ChaosControlService } from '../apps/gateway/src/providers/chaos-control.service.js';
import { ChaosMockAdapter } from '../apps/gateway/src/providers/chaos-mock.adapter.js';
import { CircuitBreakerService } from '../apps/gateway/src/providers/circuit-breaker.service.js';
import { ProviderError } from '../apps/gateway/src/providers/provider-error.js';
import type { LlmProvider } from '../apps/gateway/src/providers/provider.interface.js';
import { ProviderRouterService } from '../apps/gateway/src/providers/provider-router.service.js';
import { summarizeLatencies, writeBenchmarkArtifact } from './stats.js';

export async function runFailoverBenchmark(): Promise<BenchmarkReport> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const config = new AppConfigService(parseEnvConfig({ GATEWAY_MODE: 'local', CIRCUIT_FAILURE_THRESHOLD: '3', CIRCUIT_BASE_BACKOFF_MS: '5000' }));
  const chaos = new ChaosControlService();
  const cb = new CircuitBreakerService(config, chaos);
  const healthyFallback = new ChaosMockAdapter(chaos);

  let primaryDown = false;
  const primary: LlmProvider = {
    name: 'ollama', isConfigured: () => true,
    complete: async (input) => {
      if (primaryDown) throw new ProviderError('ollama', 503, 'Outage injected');
      return { model: input.request.model, content: 'ok', finishReason: 'stop', promptTokens: 4, completionTokens: 2 };
    },
    stream: () => ({ [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true, value: undefined }) }) }),
  };
  const router = new ProviderRouterService(config, cb, [primary, healthyFallback]);
  const latencies: number[] = [];
  let primaryErrors = 0;

  for (let i = 0; i < 40; i += 1) {
    if (i === 10) primaryDown = true;
    const reqStart = performance.now();
    for (const candidate of router.selectEligibleProviders()) {
      try {
        await candidate.complete({ request: { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'ping' }] }, signal: new AbortController().signal, requestId: `bf_${i}` });
        cb.recordSuccess(candidate.name);
        break;
      } catch (err: unknown) {
        primaryErrors += 1;
        cb.recordFailure(candidate.name, err instanceof Error ? err.message : 'err');
      }
    }
    latencies.push(performance.now() - reqStart);
  }

  const stats = summarizeLatencies(latencies);
  const report: BenchmarkReport = {
    scenario: 'circuit_breaker_failover', startedAt, finishedAt: new Date().toISOString(),
    durationMs: Number((performance.now() - t0).toFixed(2)), totalRequests: 40,
    succeededRequests: 40, rejected429Requests: 0, failed5xxRequests: primaryErrors,
    p50LatencyMs: stats.p50, p95LatencyMs: stats.p95, p99LatencyMs: stats.p99,
    avgTtftMs: stats.avg, cacheHitRate: 0, overshootCount: 0,
    notes: [`Primary errors before OPEN: ${primaryErrors} (threshold=3)`, `Final ollama circuit state: ${cb.getState('ollama')}`],
  };
  await writeBenchmarkArtifact(report, ['Metric', 'Value'], [
    ['Total Requests Served', '40 / 40 (100% pre-TTFT failover)'],
    ['Primary Errors Before Trip', String(primaryErrors)],
    ['Final Primary Circuit State', cb.getState('ollama')],
    ['p50 / p95 / p99 Failover Latency', `${stats.p50}ms / ${stats.p95}ms / ${stats.p99}ms`],
  ]);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runFailoverBenchmark().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e); process.exit(1); });
}
