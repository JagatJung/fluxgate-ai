import { TelemetrySseMessageSchema } from '@fluxgate/shared';
import { describe, expect, it } from 'vitest';
import { buildGatewayUrl } from '../api-client.js';

describe('Console API contracts', () => {
  it('builds gateway URLs and validates SSE telemetry payloads', () => {
    expect(buildGatewayUrl('/v1/telemetry/stream')).toContain('/v1/telemetry/stream');
    const parsed = TelemetrySseMessageSchema.parse({
      event: 'heartbeat',
      data: { ts: new Date().toISOString() },
    });
    expect(parsed.event).toBe('heartbeat');
  });
});
