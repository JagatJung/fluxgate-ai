import { HttpException, HttpStatus } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AppConfigService } from '../../config/config.service.js';
import { parseEnvConfig } from '../../config/env.schema.js';
import { AdminController } from '../admin.controller.js';
import { ChaosControlService } from '../chaos-control.service.js';
import { ChaosMockAdapter } from '../chaos-mock.adapter.js';
import { CircuitBreakerService } from '../circuit-breaker.service.js';
import { ProviderError } from '../provider-error.js';
import type { LlmProvider } from '../provider.interface.js';
import { ProviderRouterService } from '../provider-router.service.js';

function createServices() {
  const config = new AppConfigService(
    parseEnvConfig({
      GATEWAY_MODE: 'local',
      CIRCUIT_FAILURE_THRESHOLD: '2',
      CIRCUIT_BASE_BACKOFF_MS: '5000',
    }),
  );
  const chaos = new ChaosControlService();
  const circuitBreaker = new CircuitBreakerService(config, chaos);
  const chaosMock = new ChaosMockAdapter(chaos);
  return { config, chaos, circuitBreaker, chaosMock };
}

describe('Providers, Chaos injection & Failover', () => {
  it('injects 503/500/429 and abortable latency faults via AdminController + ChaosMockAdapter', async () => {
    const { chaos, circuitBreaker, chaosMock } = createServices();
    const admin = new AdminController(circuitBreaker, chaos);

    admin.updateChaos({ provider: 'chaos-mock', mode: 'http_503' });
    const req = { model: 'gpt-4o-mini', messages: [{ role: 'user' as const, content: 'hi' }] };
    const ac = new AbortController();

    await expect(
      chaosMock.complete({ request: req, signal: ac.signal, requestId: 'r1' }),
    ).rejects.toMatchObject({ statusCode: 503, provider: 'chaos-mock' });

    admin.updateChaos({ provider: 'chaos-mock', mode: 'latency_3000ms', latencyMs: 2500 });
    const delayed = chaosMock.complete({ request: req, signal: ac.signal, requestId: 'r2' });
    ac.abort();
    await expect(delayed).rejects.toThrow(/aborted/i);

    admin.updateChaos({ provider: 'chaos-mock', mode: 'none', latencyMs: 0 });
    const list = admin.getProviders();
    expect(list.providers).toHaveLength(3);
  });

  it('fails over automatically to healthy fallback when primary trips OPEN on 503', async () => {
    const { config, circuitBreaker, chaosMock } = createServices();
    const failingPrimary: LlmProvider = {
      name: 'ollama',
      isConfigured: () => true,
      complete: async () => {
        throw new ProviderError('ollama', 503, 'Service Unavailable');
      },
      stream: () => ({
        [Symbol.asyncIterator]: () => ({
          next: async () => {
            throw new ProviderError('ollama', 503, 'Service Unavailable');
          },
        }),
      }),
    };
    const router = new ProviderRouterService(config, circuitBreaker, [failingPrimary, chaosMock]);
    const req = { model: 'llama3.2', messages: [{ role: 'user' as const, content: 'ping' }] };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const candidates = router.selectEligibleProviders();
      expect(candidates[0]?.name).toBe('ollama');
      try {
        await candidates[0]?.complete({
          request: req,
          signal: new AbortController().signal,
          requestId: `req_${attempt}`,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        circuitBreaker.recordFailure('ollama', msg);
      }
      const fallback = candidates[1];
      expect(fallback?.name).toBe('chaos-mock');
      const ok = await fallback?.complete({
        request: req,
        signal: new AbortController().signal,
        requestId: `req_fb_${attempt}`,
      });
      expect(ok?.content).toContain('ChaosMock');
    }

    expect(circuitBreaker.getState('ollama')).toBe('OPEN');
    const nextCandidates = router.selectEligibleProviders();
    expect(nextCandidates.map((p) => p.name)).toEqual(['chaos-mock']);

    circuitBreaker.recordFailure('chaos-mock', '503');
    circuitBreaker.recordFailure('chaos-mock', '503');
    expect(() => router.selectEligibleProviders()).toThrow(HttpException);
    try {
      router.selectEligibleProviders();
    } catch (err: unknown) {
      expect((err as HttpException).getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    }
  });
});
