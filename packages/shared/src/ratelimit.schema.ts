import { z } from 'zod';

export const RateLimitDimensionSchema = z.enum(['rps', 'tpm']);
export type RateLimitDimension = z.infer<typeof RateLimitDimensionSchema>;

export const RateLimitPolicySchema = z.object({
  rpsLimit: z.number().positive(),
  rpsBurst: z.number().int().positive(),
  tpmLimit: z.number().positive(),
  tpmBurst: z.number().int().positive(),
});
export type RateLimitPolicy = z.infer<typeof RateLimitPolicySchema>;

export const RateLimitCheckInputSchema = z.object({
  apiKeyId: z.string().min(1),
  estimatedTokens: z.number().int().positive(),
  policy: RateLimitPolicySchema,
});
export type RateLimitCheckInput = z.infer<typeof RateLimitCheckInputSchema>;

export const RateLimitDecisionSchema = z.object({
  allowed: z.boolean(),
  limitRps: z.number().int().nonnegative(),
  remainingRps: z.number().int().nonnegative(),
  resetRpsSeconds: z.number().nonnegative(),
  limitTpm: z.number().int().nonnegative(),
  remainingTpm: z.number().int().nonnegative(),
  resetTpmSeconds: z.number().nonnegative(),
  retryAfterSeconds: z.number().int().nonnegative(),
  violatedDimension: RateLimitDimensionSchema.nullable(),
});
export type RateLimitDecision = z.infer<typeof RateLimitDecisionSchema>;

export const ReconcileTokensInputSchema = z.object({
  apiKeyId: z.string().min(1),
  estimatedTokens: z.number().int().nonnegative(),
  actualTokens: z.number().int().nonnegative(),
  policy: RateLimitPolicySchema,
});
export type ReconcileTokensInput = z.infer<typeof ReconcileTokensInputSchema>;

export const RateLimitHeadersSchema = z.object({
  'X-RateLimit-Limit': z.string().min(1),
  'X-RateLimit-Remaining': z.string().min(1),
  'X-RateLimit-Reset': z.string().min(1),
  'Retry-After': z.string().min(1).optional(),
});
export type RateLimitHeaders = z.infer<typeof RateLimitHeadersSchema>;
