import { EventEmitter } from 'node:events';
import { TelemetrySseMessageSchema, type GatewayTelemetryEvent } from '@fluxgate/shared';
import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../config/config.service.js';
import { parseEnvConfig } from '../../config/env.schema.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ChaosControlService } from '../../providers/chaos-control.service.js';
import { CircuitBreakerService } from '../../providers/circuit-breaker.service.js';
import { PrismaRequestLogger } from '../../proxy/request-logger.service.js';
import { TelemetryBus } from '../telemetry-bus.service.js';
import {
  TelemetryController,
  type TelemetrySseRequest,
  type TelemetrySseResponse,
} from '../telemetry.controller.js';
import { computeTelemetrySummary } from '../telemetry-metrics.helper.js';
import { TelemetryService } from '../telemetry.service.js';

function makeEvent(overrides: Partial<GatewayTelemetryEvent>): GatewayTelemetryEvent {
  return {
    requestId: 'req_1',
    timestamp: new Date().toISOString(),
    apiKeyId: 'key_demo',
    model: 'gpt-4o-mini',
    provider: 'ollama',
    statusCode: 200,
    ttftMs: 50,
    totalLatencyMs: 100,
    promptTokens: 10,
    completionTokens: 20,
    totalTokens: 30,
    cacheStatus: 'MISS',
    cacheSimilarity: null,
    rateLimitRemaining: 19,
    circuitState: 'CLOSED',
    failoverOccurred: false,
    errorCode: null,
    ...overrides,
  };
}

describe('TelemetryBus, TelemetryService & TelemetryController', () => {
  it('computes hit rate, p50/p95 TTFT, and token savings accurately', () => {
    const events: GatewayTelemetryEvent[] = [
      makeEvent({ requestId: 'r1', ttftMs: 4, cacheStatus: 'HIT', provider: null, totalTokens: 1000 }),
      makeEvent({ requestId: 'r2', ttftMs: 8, cacheStatus: 'HIT', provider: null, totalTokens: 1000 }),
      makeEvent({ requestId: 'r3', ttftMs: 120, cacheStatus: 'MISS', totalTokens: 40 }),
      makeEvent({ requestId: 'r4', ttftMs: 250, cacheStatus: 'BYPASS', totalTokens: 50 }),
    ];
    const summary = computeTelemetrySummary(events, 2);
    expect(summary.totalRequests).toBe(4);
    expect(summary.cacheHits).toBe(2);
    expect(summary.cacheMisses).toBe(1);
    expect(summary.cacheBypasses).toBe(1);
    expect(summary.cacheHitRate).toBe(0.5);
    expect(summary.p50TtftMs).toBe(8);
    expect(summary.p95TtftMs).toBe(250);
    expect(summary.tokensSaved).toBe(2000);
    expect(summary.estimatedUsdSaved).toBeCloseTo(0.0012, 6);
    expect(summary.recentLogs).toHaveLength(2);
  });

  it('streams request_completed and circuit_transition SSE frames and cleans up on close', async () => {
    const bus = new TelemetryBus();
    const prisma = new PrismaService();
    const logger = new PrismaRequestLogger(prisma, bus);
    const config = new AppConfigService(parseEnvConfig({ CIRCUIT_FAILURE_THRESHOLD: '1' }));
    const cb = new CircuitBreakerService(config, new ChaosControlService(), bus);
    const controller = new TelemetryController(bus, new TelemetryService(prisma, bus));

    const req: TelemetrySseRequest = new EventEmitter();
    const chunks: string[] = [];
    const resEmitter = new EventEmitter();
    const res: TelemetrySseResponse & EventEmitter = Object.assign(resEmitter, {
      writableEnded: false,
      status: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
      flushHeaders: vi.fn(),
      write: (chunk: string) => {
        chunks.push(chunk);
        return true;
      },
    });

    controller.streamTelemetry(req, res);
    logger.logAsync(makeEvent({ requestId: 'req_live_1', cacheStatus: 'HIT', provider: null }));
    cb.recordFailure('ollama', '503');
    resEmitter.emit('close');

    expect(chunks.length).toBeGreaterThanOrEqual(3);
    const parsedFrames = chunks.map((raw) =>
      TelemetrySseMessageSchema.parse(JSON.parse(raw.replace(/^data:\s*/, '').trim())),
    );
    expect(parsedFrames.some((f) => f.event === 'heartbeat')).toBe(true);
    expect(parsedFrames.some((f) => f.event === 'request_completed')).toBe(true);
    expect(parsedFrames.some((f) => f.event === 'circuit_transition')).toBe(true);

    const summary = await controller.getSummary('10');
    expect(summary.totalRequests).toBe(1);
    expect(summary.cacheHits).toBe(1);
  });
});
