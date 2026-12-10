import { z } from 'zod';
import {
  CircuitStateSchema,
  ProviderCircuitSnapshotSchema,
  ProviderNameSchema,
} from './circuit-breaker.schema.js';

export const CacheStatusSchema = z.enum(['HIT', 'MISS', 'BYPASS']);
export type CacheStatus = z.infer<typeof CacheStatusSchema>;

export const GatewayTelemetryEventSchema = z.object({
  requestId: z.string().min(1),
  timestamp: z.string().datetime(),
  apiKeyId: z.string().min(1),
  model: z.string().min(1),
  provider: ProviderNameSchema.nullable(),
  statusCode: z.number().int().min(100).max(599),
  ttftMs: z.number().nonnegative(),
  totalLatencyMs: z.number().nonnegative(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  cacheStatus: CacheStatusSchema,
  cacheSimilarity: z.number().min(-1).max(1).nullable(),
  rateLimitRemaining: z.number().int().nonnegative().nullable(),
  circuitState: CircuitStateSchema.nullable(),
  failoverOccurred: z.boolean(),
  errorCode: z.string().nullable(),
  phaseTimings: z
    .object({
      gcraMs: z.number().nonnegative(),
      cacheLookupMs: z.number().nonnegative(),
      upstreamTtftMs: z.number().nonnegative(),
    })
    .optional(),
});
export type GatewayTelemetryEvent = z.infer<typeof GatewayTelemetryEventSchema>;
export type RequestTelemetryEvent = GatewayTelemetryEvent;

export const TelemetrySseMessageSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal('request_completed'),
    data: GatewayTelemetryEventSchema,
  }),
  z.object({
    event: z.literal('circuit_transition'),
    data: ProviderCircuitSnapshotSchema,
  }),
  z.object({
    event: z.literal('heartbeat'),
    data: z.object({ ts: z.string().datetime() }),
  }),
]);
export type TelemetrySseMessage = z.infer<typeof TelemetrySseMessageSchema>;

export const TelemetrySummarySchema = z.object({
  totalRequests: z.number().int().nonnegative(),
  cacheHits: z.number().int().nonnegative(),
  cacheMisses: z.number().int().nonnegative(),
  cacheBypasses: z.number().int().nonnegative(),
  cacheHitRate: z.number().min(0).max(1),
  p50TtftMs: z.number().nonnegative(),
  p95TtftMs: z.number().nonnegative(),
  tokensSaved: z.number().int().nonnegative(),
  estimatedUsdSaved: z.number().nonnegative(),
  recentLogs: z.array(GatewayTelemetryEventSchema),
  timestamp: z.string().datetime(),
});
export type TelemetrySummary = z.infer<typeof TelemetrySummarySchema>;
