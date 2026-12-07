import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module.js';
import { IngestController } from '../../ingest/ingest.controller.js';
import { AdminController } from '../../providers/admin.controller.js';
import { ProxyController } from '../../proxy/proxy.controller.js';
import { FixedWindowBaselineService } from '../../ratelimit/fixed-window-baseline.service.js';
import { TelemetryController } from '../../telemetry/telemetry.controller.js';
import { HealthController } from '../health.controller.js';

describe('Gateway NestJS DI & FixedWindowBaseline', () => {
  it('compiles AppModule and resolves all controllers and services', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    expect(moduleRef.get(HealthController).getHealth().status).toBe('ok');
    expect(moduleRef.get(AdminController).getProviders().providers).toHaveLength(3);
    expect(moduleRef.get(ProxyController)).toBeDefined();
    expect(moduleRef.get(IngestController)).toBeDefined();
    expect(moduleRef.get(TelemetryController)).toBeDefined();
    await moduleRef.close();
  });

  it('computes fixed-window baseline decisions without negative remaining counts', async () => {
    const counts = new Map<string, number>();
    const baseline = new FixedWindowBaselineService({
      incr: async (k) => {
        const next = (counts.get(k) ?? 0) + 1;
        counts.set(k, next);
        return next;
      },
      incrby: async (k, amount) => {
        const next = (counts.get(k) ?? 0) + amount;
        counts.set(k, next);
        return next;
      },
      expire: async () => 1,
    });
    const policy = { rpsLimit: 1, rpsBurst: 1, tpmLimit: 100, tpmBurst: 100 };
    const first = await baseline.checkAndConsume({ apiKeyId: 'k1', estimatedTokens: 40, policy });
    const second = await baseline.checkAndConsume({ apiKeyId: 'k1', estimatedTokens: 40, policy });
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(false);
    expect(second.remainingRps).toBe(0);
    expect(second.violatedDimension).toBe('rps');
  });
});
