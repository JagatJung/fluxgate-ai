import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppConfigService } from '../../config/config.service.js';
import { parseEnvConfig } from '../../config/env.schema.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SseFormatter } from '../../proxy/sse-formatter.js';
import { createFakeResponse } from '../../proxy/__tests__/sse-proxy.test-helpers.js';
import { CacheNamespaceService } from '../cache-namespace.service.js';
import { CacheStreamReplayer } from '../cache-stream-replayer.service.js';
import { HashEmbedder } from '../hash-embedder.service.js';
import { SemanticCacheRepository } from '../semantic-cache.repository.js';
import { SemanticCacheService } from '../semantic-cache.service.js';

describe('SemanticCacheService (Docker Postgres pgvector HNSW)', () => {
  const config = new AppConfigService(parseEnvConfig({ GATEWAY_MODE: 'demo' }));
  const prisma = new PrismaService();
  const embedder = new HashEmbedder();
  const namespaces = new CacheNamespaceService(config);
  const repository = new SemanticCacheRepository(prisma);
  const service = new SemanticCacheService(
    config,
    embedder,
    namespaces,
    repository,
    new CacheStreamReplayer(new SseFormatter()),
  );
  const testPrefix = `test_ns_${randomUUID()}`;

  beforeAll(async () => {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    await prisma.$executeRaw`DELETE FROM "semantic_cache_entries" WHERE "cache_namespace" LIKE ${`${testPrefix}%`}`.catch(
      () => undefined,
    );
    await prisma.$disconnect();
  });

  it('retrieves HNSW top-1 match above threshold, isolates namespaces, respects TTL & bypass, and replays < 15ms', async () => {
    const prompt = 'Explain how Redis Lua GCRA prevents race conditions';
    const paraphrase = 'Explain how Redis Lua GCRA prevents race condition';
    const req = { model: 'gpt-4o-mini', stream: true, messages: [{ role: 'user' as const, content: prompt }] };
    const ns = namespaces.evaluate({ apiKeyId: `${testPrefix}_k1`, request: req }).cacheNamespace;
    const vec = await embedder.embed(prompt);

    await repository.insertEntry({
      cacheNamespace: ns,
      embedderModel: embedder.modelName,
      promptText: prompt,
      embedding: vec,
      model: 'gpt-4o-mini',
      content: 'Redis executes Lua scripts atomically in a single thread.',
      promptTokens: 10,
      completionTokens: 11,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const start = performance.now();
    const hit = await service.lookup({
      apiKeyId: `${testPrefix}_k1`,
      request: { model: 'gpt-4o-mini', stream: true, messages: [{ role: 'user', content: paraphrase }] },
      thresholdHeader: 0.85,
      signal: new AbortController().signal,
    });
    expect(hit.status).toBe('HIT');
    if (hit.status === 'HIT') {
      const { res, headers } = createFakeResponse();
      service.replayStreamingHit('req_pg_1', 'gpt-4o-mini', hit.hit, res);
      expect(performance.now() - start).toBeLessThan(15);
      expect(headers.get('x-cache-status')).toBe('HIT');
    }

    const wrongNs = await service.lookup({
      apiKeyId: `${testPrefix}_k2`,
      request: req,
      signal: new AbortController().signal,
    });
    expect(wrongNs.status).toBe('MISS');

    const bypassed = await service.lookup({
      apiKeyId: `${testPrefix}_k1`,
      request: req,
      bypassHeader: true,
      signal: new AbortController().signal,
    });
    expect(bypassed.status).toBe('BYPASS');

    const expiredKey = `${testPrefix}_expired`;
    const expiredNs = namespaces.evaluate({ apiKeyId: expiredKey, request: req }).cacheNamespace;
    await repository.insertEntry({
      cacheNamespace: expiredNs,
      embedderModel: embedder.modelName,
      promptText: prompt,
      embedding: vec,
      model: 'gpt-4o-mini',
      content: 'Expired response',
      promptTokens: 5,
      completionTokens: 5,
      expiresAt: new Date(Date.now() - 10_000),
    });
    const expiredLookup = await service.lookup({
      apiKeyId: expiredKey,
      request: req,
      signal: new AbortController().signal,
    });
    expect(expiredLookup.status).toBe('MISS');
  });
});
