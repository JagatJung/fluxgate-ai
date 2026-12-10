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

const USD_PER_1K_TOKENS = 0.0006;
const SUMMARY_CACHE_TTL_MS = 1_500;

interface AggregateRow {
  total: bigint;
  hits: bigint;
  misses: bigint;
  bypasses: bigint;
  tokensSaved: bigint | null;
  p50: number | null;
  p95: number | null;
}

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

function buildSummaryFromAgg(agg: AggregateRow, recentRows: RequestLog[]): TelemetrySummary {
  const total = Number(agg.total);
  const cacheHits = Number(agg.hits);
  const tokensSaved = Number(agg.tokensSaved ?? 0);
  return {
    totalRequests: total, cacheHits, cacheMisses: Number(agg.misses), cacheBypasses: Number(agg.bypasses),
    cacheHitRate: Number((cacheHits / total).toFixed(4)),
    p50TtftMs: Number((agg.p50 ?? 0).toFixed(2)), p95TtftMs: Number((agg.p95 ?? 0).toFixed(2)),
    tokensSaved, estimatedUsdSaved: Number(((tokensSaved / 1000) * USD_PER_1K_TOKENS).toFixed(6)),
    recentLogs: recentRows.map(mapDbRowToEvent), timestamp: new Date().toISOString(),
  };
}

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);
  private cachedSummary: { limit: number; value: TelemetrySummary; expiresAt: number } | null = null;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TelemetryBus) private readonly bus: TelemetryBus,
  ) {}

  async getSummary(recentLimit = 50): Promise<TelemetrySummary> {
    const safeLimit = Math.max(1, Math.min(200, recentLimit));
    const now = Date.now();
    if (this.cachedSummary !== null && this.cachedSummary.limit === safeLimit && this.cachedSummary.expiresAt > now) {
      return this.cachedSummary.value;
    }
    const summary = await this.computeFreshSummary(safeLimit);
    this.cachedSummary = { limit: safeLimit, value: summary, expiresAt: now + SUMMARY_CACHE_TTL_MS };
    return summary;
  }

  private async computeFreshSummary(safeLimit: number): Promise<TelemetrySummary> {
    if (this.prisma.isAvailable) {
      try {
        const dbSummary = await this.queryDbSummary(safeLimit);
        if (dbSummary !== null) return dbSummary;
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Falling back to in-memory telemetry buffer: ${msg}`);
      }
    }
    return computeTelemetrySummary(this.bus.getRecentEvents(), safeLimit);
  }

  private async queryDbSummary(safeLimit: number): Promise<TelemetrySummary | null> {
    const [aggRows, recentRows] = await Promise.all([
      this.prisma.$queryRaw<AggregateRow[]>`
        SELECT
          COUNT(*) AS "total",
          COUNT(*) FILTER (WHERE "cache_status" = 'HIT') AS "hits",
          COUNT(*) FILTER (WHERE "cache_status" = 'MISS') AS "misses",
          COUNT(*) FILTER (WHERE "cache_status" = 'BYPASS') AS "bypasses",
          COALESCE(SUM("total_tokens") FILTER (WHERE "cache_status" = 'HIT'), 0) AS "tokensSaved",
          COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY "ttft_ms"), 0)::float8 AS "p50",
          COALESCE(percentile_cont(0.95) WITHIN GROUP (ORDER BY "ttft_ms"), 0)::float8 AS "p95"
        FROM (SELECT "cache_status", "total_tokens", "ttft_ms" FROM "request_logs" ORDER BY "created_at" DESC LIMIT 500) AS "recent"
      `,
      this.prisma.requestLog.findMany({ orderBy: { createdAt: 'desc' }, take: safeLimit }),
    ]);
    const agg = aggRows[0];
    if (agg === undefined || Number(agg.total) === 0) return null;
    return buildSummaryFromAgg(agg, recentRows);
  }
}
