import { Inject, Injectable, Logger } from '@nestjs/common';
import type { RequestLog } from '@prisma/client';
import {
  CacheStatusSchema,
  CircuitStateSchema,
  ProviderNameSchema,
  type GatewayTelemetryEvent,
  type TelemetrySummary,
} from '@fluxgate/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelemetryBus } from './telemetry-bus.service.js';
import { computeTelemetrySummary } from './telemetry-metrics.helper.js';

function mapDbRowToEvent(row: RequestLog): GatewayTelemetryEvent {
  const prov = ProviderNameSchema.safeParse(row.provider);
  const cache = CacheStatusSchema.safeParse(row.cacheStatus);
  const circuit = CircuitStateSchema.safeParse(row.circuitState);
  return {
    requestId: row.requestId, timestamp: row.createdAt.toISOString(), apiKeyId: row.apiKeyId,
    model: row.model, provider: prov.success ? prov.data : null, statusCode: row.statusCode,
    ttftMs: row.ttftMs, totalLatencyMs: row.totalLatencyMs, promptTokens: row.promptTokens,
    completionTokens: row.completionTokens, totalTokens: row.totalTokens,
    cacheStatus: cache.success ? cache.data : 'BYPASS', cacheSimilarity: row.cacheSimilarity,
    rateLimitRemaining: null, circuitState: circuit.success ? circuit.data : null,
    failoverOccurred: row.failoverOccurred, errorCode: row.errorCode,
  };
}

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TelemetryBus) private readonly bus: TelemetryBus,
  ) {}

  async getSummary(recentLimit = 50): Promise<TelemetrySummary> {
    const safeLimit = Math.max(1, Math.min(200, recentLimit));
    try {
      const rows = await this.prisma.requestLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      if (rows.length > 0) {
        return computeTelemetrySummary(rows.map(mapDbRowToEvent), safeLimit);
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Falling back to in-memory telemetry buffer: ${msg}`);
    }
    return computeTelemetrySummary(this.bus.getRecentEvents(), safeLimit);
  }
}
