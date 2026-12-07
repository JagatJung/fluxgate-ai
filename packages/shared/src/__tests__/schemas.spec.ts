import { describe, expect, it } from 'vitest';
import {
  BenchmarkReportSchema,
  ChatCompletionRequestSchema,
  IngestWebhookPayloadSchema,
  TelemetrySummarySchema,
} from '../index.js';

describe('@fluxgate/shared Zod contracts', () => {
  it('validates OpenAI chat completion requests with response_format', () => {
    const parsed = ChatCompletionRequestSchema.parse({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Hello' }],
      response_format: { type: 'json_object' },
      stream: true,
    });
    expect(parsed.response_format?.type).toBe('json_object');
  });

  it('validates ingest webhook defaults and telemetry summary', () => {
    const ingest = IngestWebhookPayloadSchema.parse({
      slug: 'post-1',
      title: 'Title',
      content: 'Body',
    });
    expect(ingest.event).toBe('afterPublish');

    const summary = TelemetrySummarySchema.parse({
      totalRequests: 1,
      cacheHits: 1,
      cacheMisses: 0,
      cacheBypasses: 0,
      cacheHitRate: 1,
      p50TtftMs: 4,
      p95TtftMs: 4,
      tokensSaved: 20,
      estimatedUsdSaved: 0.000012,
      recentLogs: [],
      timestamp: new Date().toISOString(),
    });
    expect(summary.cacheHitRate).toBe(1);
    expect(BenchmarkReportSchema.safeParse({}).success).toBe(false);
  });
});
