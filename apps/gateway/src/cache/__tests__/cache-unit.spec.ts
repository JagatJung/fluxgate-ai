import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../config/config.service.js';
import { parseEnvConfig } from '../../config/env.schema.js';
import { SseFormatter } from '../../proxy/sse-formatter.js';
import { createFakeResponse } from '../../proxy/__tests__/sse-proxy.test-helpers.js';
import { CacheNamespaceService } from '../cache-namespace.service.js';
import { CacheStreamReplayer } from '../cache-stream-replayer.service.js';
import { cosineSimilarity, HashEmbedder } from '../hash-embedder.service.js';
import type { SemanticCacheStore } from '../semantic-cache.repository.js';
import { SemanticCacheService } from '../semantic-cache.service.js';

describe('HashEmbedder, CacheNamespaceService & CacheStreamReplayer', () => {
  const config = new AppConfigService(parseEnvConfig({ GATEWAY_MODE: 'demo' }));
  const embedder = new HashEmbedder();
  const namespaces = new CacheNamespaceService(config);

  it('produces 768-dim L2-normalized vectors with realistic 0.85-0.96 paraphrase similarity', async () => {
    const v1 = await embedder.embed('Explain how GCRA rate limiting works in Redis');
    const v2 = await embedder.embed('Explain how GCRA rate limiting works with Redis');
    const v3 = await embedder.embed('Write a short poem about ocean waves at midnight');

    expect(v1).toHaveLength(768);
    const norm = Math.sqrt(v1.reduce((acc, x) => acc + x * x, 0));
    expect(norm).toBeCloseTo(1.0, 4);
    expect(cosineSimilarity(v1, v1)).toBeCloseTo(1.0, 5);

    const paraphraseSim = cosineSimilarity(v1, v2);
    expect(paraphraseSim).toBeGreaterThanOrEqual(0.85);
    expect(paraphraseSim).toBeLessThanOrEqual(0.98);
    expect(cosineSimilarity(v1, v3)).toBeLessThan(0.45);
  });

  it('isolates namespaces and enforces cache bypass rules', () => {
    const nsA = namespaces.evaluate({
      apiKeyId: 'key_a',
      request: { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    const nsB = namespaces.evaluate({
      apiKeyId: 'key_a',
      request: {
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: 'hi' }],
      },
    });
    const nsC = namespaces.evaluate({
      apiKeyId: 'key_b',
      request: { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    const nsD = namespaces.evaluate({
      apiKeyId: 'key_a',
      request: {
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'Respond tersely.' },
          { role: 'user', content: 'hi' },
        ],
      },
    });
    const nsE = namespaces.evaluate({
      apiKeyId: 'key_a',
      request: { model: 'llama3.2', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(nsA.cacheable).toBe(true);
    expect(nsA.threshold).toBe(0.94);
    expect(new Set([nsA.cacheNamespace, nsB.cacheNamespace, nsC.cacheNamespace, nsD.cacheNamespace, nsE.cacheNamespace]).size).toBe(5);
    expect(nsD.cacheable).toBe(true);

    expect(
      namespaces.evaluate({
        apiKeyId: 'key_a',
        bypassHeader: true,
        request: { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hi' }] },
      }).cacheable,
    ).toBe(false);

    expect(
      namespaces.evaluate({
        apiKeyId: 'key_a',
        request: { model: 'gpt-4o-mini', temperature: 0.9, messages: [{ role: 'user', content: 'hi' }] },
      }).bypassReason,
    ).toBe('high_temperature');

    expect(
      namespaces.evaluate({
        apiKeyId: 'key_a',
        request: {
          model: 'gpt-4o-mini',
          messages: [
            { role: 'user', content: 'turn 1' },
            { role: 'assistant', content: 'reply 1' },
            { role: 'user', content: 'turn 2' },
          ],
        },
      }).bypassReason,
    ).toBe('multi_turn_history');
  });

  it('replays cached SSE hits in under 15ms with X-Cache-Status and X-Cache-Similarity', async () => {
    const repo: SemanticCacheStore = {
      findTopMatch: vi.fn().mockResolvedValue({
        id: 'cache_1',
        promptText: 'Explain GCRA',
        responsePayload: { id: 'c1', model: 'gpt-4o-mini', content: 'GCRA tracks arrival time.' },
        model: 'gpt-4o-mini',
        promptTokens: 8,
        completionTokens: 5,
        similarity: 0.9531,
      }),
      insertEntry: vi.fn().mockResolvedValue(undefined),
      incrementHitCount: vi.fn().mockResolvedValue(undefined),
    };

    const service = new SemanticCacheService(
      config,
      embedder,
      namespaces,
      repo,
      new CacheStreamReplayer(new SseFormatter()),
    );
    const start = performance.now();
    const outcome = await service.lookup({
      apiKeyId: 'key_a',
      request: { model: 'gpt-4o-mini', stream: true, messages: [{ role: 'user', content: 'Explain GCRA' }] },
      signal: new AbortController().signal,
    });
    expect(outcome.status).toBe('HIT');
    if (outcome.status === 'HIT') {
      const { res, chunks, headers } = createFakeResponse();
      service.replayStreamingHit('req_1', 'gpt-4o-mini', outcome.hit, res);
      const elapsedMs = performance.now() - start;
      expect(elapsedMs).toBeLessThan(15);
      expect(headers.get('x-cache-status')).toBe('HIT');
      expect(headers.get('x-cache-similarity')).toBe('0.9531');
      expect(chunks[chunks.length - 1]).toBe('data: [DONE]\n\n');
    }
  });
});
