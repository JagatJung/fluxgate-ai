import { EventEmitter } from 'node:events';
import { vi } from 'vitest';
import { AppConfigService } from '../../config/config.service.js';
import { parseEnvConfig } from '../../config/env.schema.js';
import { ChaosControlService } from '../../providers/chaos-control.service.js';
import { CircuitBreakerService } from '../../providers/circuit-breaker.service.js';
import { ProviderRouterService } from '../../providers/provider-router.service.js';
import type { LlmProvider } from '../../providers/provider.interface.js';
import type { RateLimiter } from '../../ratelimit/ratelimit.interface.js';
import { ProxyService } from '../proxy.service.js';
import type { GatewayHttpResponse, ProxyExecutionContext } from '../proxy.types.js';
import { SseFormatter } from '../sse-formatter.js';
import { TokenEstimator } from '../token-estimator.js';

export function createFakeResponse() {
  const chunks: string[] = [];
  const headers = new Map<string, string>();
  const emitter = new EventEmitter();
  const res: GatewayHttpResponse & EventEmitter = Object.assign(emitter, {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    setHeader(key: string, val: string) {
      headers.set(key.toLowerCase(), val);
    },
    flushHeaders() {
      this.headersSent = true;
    },
    write(data: string) {
      chunks.push(data);
      return true;
    },
    end() {
      this.writableEnded = true;
    },
    json(body: unknown) {
      chunks.push(JSON.stringify(body));
      this.writableEnded = true;
    },
  });
  return { res, chunks, headers };
}

export function buildTestContext(signal: AbortSignal, stream = true): ProxyExecutionContext {
  return {
    requestId: 'req_sse_1',
    apiKeyId: 'key_1',
    policy: { rpsLimit: 10, rpsBurst: 20, tpmLimit: 60000, tpmBurst: 120000 },
    estimatedTokens: 100,
    rateLimitRemaining: 19,
    request: { model: 'gpt-4o-mini', stream, messages: [{ role: 'user', content: 'hi' }] },
    signal,
  };
}

export function createProxyHarness(providers: readonly LlmProvider[]) {
  const config = new AppConfigService(
    parseEnvConfig({ GATEWAY_MODE: 'local', CIRCUIT_FAILURE_THRESHOLD: '2' }),
  );
  const chaos = new ChaosControlService();
  const cb = new CircuitBreakerService(config, chaos);
  const router = new ProviderRouterService(config, cb, providers);
  const reconcileTokens = vi.fn().mockResolvedValue(undefined);
  const rateLimiter: RateLimiter = { checkAndConsume: vi.fn(), reconcileTokens };
  const proxy = new ProxyService(router, cb, rateLimiter, new SseFormatter(), new TokenEstimator(), {
    logAsync: vi.fn(),
  });
  return { proxy, cb, reconcileTokens };
}
