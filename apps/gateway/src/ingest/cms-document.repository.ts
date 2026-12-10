import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { SemanticSearchHitSchema, type SemanticSearchHit } from '@fluxgate/shared';
import { z } from 'zod';
import { toPgVectorLiteral } from '../common/vector-sql.helper.js';
import { PrismaService } from '../prisma/prisma.service.js';

const SearchRowRawSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  content: z.string(),
  similarity: z.number(),
  embedderModel: z.string().min(1),
  metadata: z.record(z.unknown()).nullable(),
  updatedAt: z.union([z.date(), z.string()]),
});

export interface UpsertCmsDocumentInput {
  id?: string | undefined;
  slug: string;
  title: string;
  content: string;
  embedderModel: string;
  embedding: readonly number[];
  metadata?: Record<string, unknown> | undefined;
}

export interface SearchCmsDocumentsQuery {
  embedderModel: string;
  embedding: readonly number[];
  topK: number;
  minSimilarity: number;
}

export interface CmsDocumentStore {
  upsertDocument(input: UpsertCmsDocumentInput): Promise<{ id: string; slug: string }>;
  searchSimilar(query: SearchCmsDocumentsQuery): Promise<SemanticSearchHit[]>;
}

@Injectable()
export class PrismaCmsDocumentRepository implements CmsDocumentStore {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async upsertDocument(input: UpsertCmsDocumentInput): Promise<{ id: string; slug: string }> {
    const id = input.id ?? `doc_${randomUUID()}`;
    const vectorLiteral = toPgVectorLiteral(input.embedding);
    const metaJson = input.metadata !== undefined ? JSON.stringify(input.metadata) : null;
    await this.prisma.$executeRaw`
      INSERT INTO "cms_documents" (
        "id", "slug", "title", "content", "embedder_model", "embedding", "metadata", "created_at", "updated_at"
      ) VALUES (
        ${id}, ${input.slug}, ${input.title}, ${input.content}, ${input.embedderModel},
        ${vectorLiteral}::vector, ${metaJson}::jsonb, NOW(), NOW()
      )
      ON CONFLICT ("slug") DO UPDATE SET
        "title" = EXCLUDED."title",
        "content" = EXCLUDED."content",
        "embedder_model" = EXCLUDED."embedder_model",
        "embedding" = EXCLUDED."embedding",
        "metadata" = EXCLUDED."metadata",
        "updated_at" = NOW()
    `;
    const saved = await this.prisma.cmsDocument.findUnique({
      where: { slug: input.slug },
      select: { id: true, slug: true },
    });
    return saved ?? { id, slug: input.slug };
  }

  async searchSimilar(query: SearchCmsDocumentsQuery): Promise<SemanticSearchHit[]> {
    const vectorLiteral = toPgVectorLiteral(query.embedding);
    const rows = await this.prisma.$queryRaw<unknown[]>`
      SELECT
        "id",
        "slug",
        "title",
        "content",
        (1 - ("embedding" <=> ${vectorLiteral}::vector))::float8 AS "similarity",
        "embedder_model" AS "embedderModel",
        "metadata",
        "updated_at" AS "updatedAt"
      FROM "cms_documents"
      WHERE "embedder_model" = ${query.embedderModel}
      ORDER BY "embedding" <=> ${vectorLiteral}::vector ASC
      LIMIT ${query.topK}
    `;
    const hits: SemanticSearchHit[] = [];
    for (const row of rows) {
      const parsed = SearchRowRawSchema.parse(row);
      if (parsed.similarity < query.minSimilarity) continue;
      const updatedIso = parsed.updatedAt instanceof Date ? parsed.updatedAt.toISOString() : parsed.updatedAt;
      hits.push(SemanticSearchHitSchema.parse({ ...parsed, updatedAt: updatedIso }));
    }
    return hits;
  }
}
