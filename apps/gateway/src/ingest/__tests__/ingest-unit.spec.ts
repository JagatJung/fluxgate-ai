import type { ExecutionContext } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { cosineSimilarity, HashEmbedder } from '../../cache/hash-embedder.service.js';
import { ApiKeyAuthGuard } from '../../ratelimit/api-key-auth.guard.js';
import { GcraRateLimitGuard } from '../../ratelimit/gcra-rate-limit.guard.js';
import type { RateLimiter } from '../../ratelimit/ratelimit.interface.js';
import type { CmsDocumentStore } from '../cms-document.repository.js';
import { IngestController } from '../ingest.controller.js';
import { IngestService } from '../ingest.service.js';

describe('IngestController, IngestService & GcraRateLimitGuard compatibility', () => {
  it('embeds afterPublish content, upserts, and returns top-k cosine hits', async () => {
    const embedder = new HashEmbedder();
    const docs = new Map<string, { id: string; slug: string; title: string; content: string; vec: number[] }>();
    const store: CmsDocumentStore = {
      upsertDocument: async (input) => {
        const id = input.id ?? `doc_${input.slug}`;
        docs.set(input.slug, {
          id,
          slug: input.slug,
          title: input.title,
          content: input.content,
          vec: [...input.embedding],
        });
        return { id, slug: input.slug };
      },
      searchSimilar: async (query) => {
        return Array.from(docs.values())
          .map((d) => ({
            id: d.id,
            slug: d.slug,
            title: d.title,
            content: d.content,
            similarity: cosineSimilarity(query.embedding, d.vec),
            embedderModel: query.embedderModel,
            metadata: null,
            updatedAt: new Date().toISOString(),
          }))
          .filter((h) => h.similarity >= query.minSimilarity)
          .sort((a, b) => b.similarity - a.similarity)
          .slice(0, query.topK);
      },
    };
    const controller = new IngestController(new IngestService(embedder, store));

    const indexed = await controller.handleWebhook({
      event: 'afterPublish',
      slug: 'redis-gcra-guide',
      title: 'Atomic Redis Lua GCRA Rate Limiting',
      content: 'Use redis.call TIME inside Lua to prevent clock drift across gateway replicas.',
    });
    expect(indexed.status).toBe('indexed');
    expect(indexed.dimensions).toBe(768);

    await controller.handleWebhook({
      slug: 'baking-sourdough',
      title: 'Sourdough Starter Care',
      content: 'Feed wild yeast flour and warm water every twelve hours.',
    });

    const search = await controller.handleSemanticSearch({
      query: 'Redis Lua GCRA clock drift',
      topK: 1,
      minSimilarity: 0.2,
    });
    expect(search.results).toHaveLength(1);
    expect(search.results[0]?.slug).toBe('redis-gcra-guide');
  });

  it('rejects invalid ingest payloads and allows webhook payloads through GcraRateLimitGuard', async () => {
    const controller = new IngestController(new IngestService(new HashEmbedder(), {
      upsertDocument: vi.fn(),
      searchSimilar: vi.fn(),
    }));
    await expect(controller.handleWebhook({ slug: 'missing-content' })).rejects.toBeInstanceOf(
      BadRequestException,
    );

    const limiter: RateLimiter = {
      checkAndConsume: vi.fn().mockResolvedValue({
        allowed: true,
        limitRps: 10,
        remainingRps: 9,
        resetRpsSeconds: 1,
        limitTpm: 60000,
        remainingTpm: 59950,
        resetTpmSeconds: 1,
        retryAfterSeconds: 0,
        violatedDimension: null,
      }),
      reconcileTokens: vi.fn(),
    };
    const authGuard = new ApiKeyAuthGuard({
      findActiveByHash: async () => ({
        id: 'key_1',
        name: 'Demo',
        policy: { rpsLimit: 10, rpsBurst: 20, tpmLimit: 60000, tpmBurst: 120000 },
      }),
    });
    const rateGuard = new GcraRateLimitGuard(limiter);
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer fg_demo_local_key_12345' },
      body: { slug: 'a', title: 'b', content: 'some webhook content' },
    };
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ headersSent: false, setHeader: vi.fn() }),
      }),
    } as ExecutionContext;

    await expect(authGuard.canActivate(ctx)).resolves.toBe(true);
    await expect(rateGuard.canActivate(ctx)).resolves.toBe(true);
  });
});
