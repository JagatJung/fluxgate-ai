import { TelemetrySummarySchema, type TelemetrySummary } from '@fluxgate/shared';
import { buildGatewayUrl, fetchValidated } from './api-client.js';

export function getTelemetryStreamUrl(): string {
  return buildGatewayUrl('/v1/telemetry/stream');
}

export function fetchTelemetrySummary(limit = 50): Promise<TelemetrySummary> {
  return fetchValidated(`/v1/telemetry/summary?limit=${limit}`, TelemetrySummarySchema);
}
