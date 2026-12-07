import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HashEmbedder } from '../../cache/hash-embedder.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PrismaCmsDocumentRepository } from '../cms-document.repository.js';
import { IngestService } from '../ingest.service.js';

describe('IngestService (Docker Postgres pgvector HNSW)', () => {
  const prisma = new PrismaService();
  const embedder = new HashEmbedder();
  const service = new IngestService(embedder, new PrismaCmsDocumentRepository(prisma));
  const suffix = randomUUID().slice(0, 8);
  const slugs = [`pg-gcra-${suffix}`, `pg-pasta-${suffix}`];

  beforeAll(async () => {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    for (const slug of slugs) {
      await prisma.cmsDocument.deleteMany({ where: { slug } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it('ingests CMS webhook payloads and returns top-k cosine-similar documents', async () => {
    const first = await service.ingestWebhook({
      event: 'afterPublish',
      slug: slugs[0] ?? 'pg-gcra',
      title: 'FluxGate GCRA Rate Limiter',
      content: 'Atomic dual-dimension RPS and TPM enforcement inside Redis Lua.',
      metadata: { category: 'architecture' },
    });
    expect(first.status).toBe('indexed');

    await service.ingestWebhook({
      event: 'afterPublish',
      slug: slugs[1] ?? 'pg-pasta',
      title: 'Homemade Tomato Pasta',
      content: 'Simmer ripe San Marzano tomatoes with garlic and fresh basil.',
    });

    const result = await service.semanticSearch({
      query: 'Redis Lua GCRA rate limiter',
      topK: 1,
      minSimilarity: 0.2,
    });
    expect(result.results).toHaveLength(1);
    expect(result.results[0]?.slug).toBe(slugs[0]);
  });
});
