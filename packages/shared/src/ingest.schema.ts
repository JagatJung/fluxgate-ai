import { z } from 'zod';

export const IngestWebhookPayloadSchema = z.object({
  event: z.enum(['afterPublish', 'afterUpdate', 'upsert']).default('afterPublish'),
  id: z.string().min(1).optional(),
  slug: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
  metadata: z.record(z.unknown()).optional(),
});
export type IngestWebhookPayload = z.infer<typeof IngestWebhookPayloadSchema>;

export const IngestWebhookResponseSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  embedderModel: z.string().min(1),
  dimensions: z.number().int().positive(),
  status: z.literal('indexed'),
});
export type IngestWebhookResponse = z.infer<typeof IngestWebhookResponseSchema>;

export const SemanticSearchRequestSchema = z.object({
  query: z.string().min(1),
  topK: z.number().int().min(1).max(50).optional(),
  minSimilarity: z.number().min(0).max(1).optional(),
});
export type SemanticSearchRequest = z.infer<typeof SemanticSearchRequestSchema>;

export const SemanticSearchHitSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  content: z.string(),
  similarity: z.number().min(-1).max(1),
  embedderModel: z.string().min(1),
  metadata: z.record(z.unknown()).nullable(),
  updatedAt: z.string().datetime(),
});
export type SemanticSearchHit = z.infer<typeof SemanticSearchHitSchema>;

export const SemanticSearchResponseSchema = z.object({
  query: z.string().min(1),
  embedderModel: z.string().min(1),
  results: z.array(SemanticSearchHitSchema),
  latencyMs: z.number().nonnegative(),
});
export type SemanticSearchResponse = z.infer<typeof SemanticSearchResponseSchema>;
