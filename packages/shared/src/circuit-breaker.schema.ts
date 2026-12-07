import { z } from 'zod';

export const ProviderNameSchema = z.enum(['ollama', 'openai', 'chaos-mock']);
export type ProviderName = z.infer<typeof ProviderNameSchema>;

export const CircuitStateSchema = z.enum(['CLOSED', 'OPEN', 'HALF-OPEN']);
export type CircuitState = z.infer<typeof CircuitStateSchema>;

export const ChaosModeSchema = z.enum([
  'none',
  'http_500',
  'http_429',
  'http_503',
  'latency_3000ms',
]);
export type ChaosMode = z.infer<typeof ChaosModeSchema>;

export const ProviderChaosConfigSchema = z.object({
  mode: ChaosModeSchema,
  failureRate: z.number().min(0).max(1),
  latencyMs: z.number().int().min(0).max(30000),
});
export type ProviderChaosConfig = z.infer<typeof ProviderChaosConfigSchema>;

export const ProviderCircuitSnapshotSchema = z.object({
  provider: ProviderNameSchema,
  state: CircuitStateSchema,
  failureCount: z.number().int().nonnegative(),
  consecutiveOpenTrips: z.number().int().nonnegative(),
  openedAtMs: z.number().int().nullable(),
  nextAttemptAtMs: z.number().int().nullable(),
  lastError: z.string().nullable(),
  chaos: ProviderChaosConfigSchema,
});
export type ProviderCircuitSnapshot = z.infer<typeof ProviderCircuitSnapshotSchema>;

export const AdminChaosUpdateSchema = z.object({
  provider: ProviderNameSchema,
  mode: ChaosModeSchema,
  failureRate: z.number().min(0).max(1).optional(),
  latencyMs: z.number().int().min(0).max(30000).optional(),
});
export type AdminChaosUpdate = z.infer<typeof AdminChaosUpdateSchema>;

export const AdminProvidersResponseSchema = z.object({
  providers: z.array(ProviderCircuitSnapshotSchema),
  timestamp: z.string().datetime(),
});
export type AdminProvidersResponse = z.infer<typeof AdminProvidersResponseSchema>;
