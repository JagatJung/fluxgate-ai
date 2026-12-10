import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { toPgVectorLiteral } from '../common/vector-sql.helper.js';
import { PrismaService } from '../prisma/prisma.service.js';

const CachedPayloadSchema = z.object({
  id: z.string().min(1),
  model: z.string().min(1),
  content: z.string(),
});

const CacheMatchRowSchema = z.object({
  id: z.string().min(1),
  promptText: z.string(),
  responsePayload: CachedPayloadSchema,
  model: z.string().min(1),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  similarity: z.number(),
});

export type SemanticCacheHit = z.infer<typeof CacheMatchRowSchema>;

export interface CacheLookupQuery {
  cacheNamespace: string;
  embedderModel: string;
  embedding: readonly number[];
  threshold: number;
}

export interface CacheStoreInput {
  cacheNamespace: string;
  embedderModel: string;
  promptText: string;
  embedding: readonly number[];
  model: string;
  content: string;
  promptTokens: number;
  completionTokens: number;
  expiresAt: Date;
}

export interface SemanticCacheStore {
  findTopMatch(query: CacheLookupQuery): Promise<SemanticCacheHit | null>;
  insertEntry(input: CacheStoreInput): Promise<void>;
  incrementHitCount(id: string): Promise<void>;
  pruneExpired?(limit?: number): Promise<number>;
}

@Injectable()
export class SemanticCacheRepository implements SemanticCacheStore {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findTopMatch(query: CacheLookupQuery): Promise<SemanticCacheHit | null> {
    const vectorLiteral = toPgVectorLiteral(query.embedding);
    const rows = await this.prisma.$queryRaw<unknown[]>`
      SELECT
        "id",
        "prompt_text" AS "promptText",
        "response_payload" AS "responsePayload",
        "model",
        "prompt_tokens" AS "promptTokens",
        "completion_tokens" AS "completionTokens",
        (1 - ("prompt_embedding" <=> ${vectorLiteral}::vector))::float8 AS "similarity"
      FROM "semantic_cache_entries"
      WHERE "cache_namespace" = ${query.cacheNamespace}
        AND "embedder_model" = ${query.embedderModel}
        AND "expires_at" > NOW()
      ORDER BY "prompt_embedding" <=> ${vectorLiteral}::vector ASC
      LIMIT 1
    `;
    const first = rows[0];
    if (first === undefined) {
      return null;
    }
    const parsed = CacheMatchRowSchema.parse(first);
    return parsed.similarity >= query.threshold ? parsed : null;
  }

  async insertEntry(input: CacheStoreInput): Promise<void> {
    const id = `cache_${randomUUID()}`;
    const vectorLiteral = toPgVectorLiteral(input.embedding);
    const payloadJson = JSON.stringify({
      id,
      model: input.model,
      content: input.content,
    });
    await this.prisma.$executeRaw`
      INSERT INTO "semantic_cache_entries" (
        "id", "cache_namespace", "embedder_model", "prompt_text",
        "prompt_embedding", "response_payload", "model",
        "prompt_tokens", "completion_tokens", "hit_count", "expires_at"
      ) VALUES (
        ${id}, ${input.cacheNamespace}, ${input.embedderModel}, ${input.promptText},
        ${vectorLiteral}::vector, ${payloadJson}::jsonb, ${input.model},
        ${input.promptTokens}, ${input.completionTokens}, 0, ${input.expiresAt}
      )
    `;
  }

  async incrementHitCount(id: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "semantic_cache_entries"
      SET "hit_count" = "hit_count" + 1
      WHERE "id" = ${id}
    `;
  }

  async pruneExpired(limit = 500): Promise<number> {
    const deleted = await this.prisma.$executeRaw`
      DELETE FROM "semantic_cache_entries"
      WHERE "id" IN (
        SELECT "id" FROM "semantic_cache_entries"
        WHERE "expires_at" <= NOW()
        LIMIT ${limit}
      )
    `;
    return Number(deleted);
  }
}
