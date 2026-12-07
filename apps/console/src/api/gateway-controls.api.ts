import {
  AdminProvidersResponseSchema,
  BenchmarkReportSchema,
  BurstComparisonResultSchema,
  CacheInspectResponseSchema,
  ChatCompletionResponseSchema,
  ProviderCircuitSnapshotSchema,
  type AdminChaosUpdate,
  type AdminProvidersResponse,
  type BenchmarkReport,
  type BenchmarkRunRequest,
  type BurstComparisonRequest,
  type BurstComparisonResult,
  type CacheInspectRequest,
  type CacheInspectResponse,
  type ChatCompletionRequest,
  type ChatCompletionResponse,
  type ProviderCircuitSnapshot,
} from '@fluxgate/shared';
import { fetchValidated } from './api-client.js';

const DEMO_KEY = 'fg_demo_local_key_12345';

export function fetchProviders(): Promise<AdminProvidersResponse> {
  return fetchValidated('/admin/providers', AdminProvidersResponseSchema);
}

export function updateProviderChaos(payload: AdminChaosUpdate): Promise<ProviderCircuitSnapshot> {
  return fetchValidated('/admin/chaos', ProviderCircuitSnapshotSchema, {
    method: 'POST',
    body: payload,
  });
}

export function triggerBurstCompare(
  payload: Partial<BurstComparisonRequest> = {},
): Promise<BurstComparisonResult> {
  return fetchValidated('/admin/burst-compare', BurstComparisonResultSchema, {
    method: 'POST',
    body: payload,
  });
}

export function inspectSemanticCache(payload: CacheInspectRequest): Promise<CacheInspectResponse> {
  return fetchValidated('/admin/cache/inspect', CacheInspectResponseSchema, {
    method: 'POST',
    body: payload,
  });
}

export function runGatewayBenchmark(payload: BenchmarkRunRequest): Promise<BenchmarkReport> {
  return fetchValidated('/admin/benchmarks/run', BenchmarkReportSchema, {
    method: 'POST',
    body: payload,
  });
}

export function sendDemoChatCompletion(
  payload: ChatCompletionRequest,
  options?: { cacheThreshold?: number; cacheBypass?: boolean },
): Promise<ChatCompletionResponse> {
  const headers: Record<string, string> = { authorization: `Bearer ${DEMO_KEY}` };
  if (options?.cacheThreshold !== undefined) headers['x-cache-threshold'] = String(options.cacheThreshold);
  if (options?.cacheBypass === true) headers['x-cache-bypass'] = 'true';
  return fetchValidated('/v1/chat/completions', ChatCompletionResponseSchema, {
    method: 'POST',
    body: payload,
    headers,
  });
}
