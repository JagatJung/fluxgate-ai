import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { ProviderError } from '../../providers/provider-error.js';
import type { LlmProvider, ProviderStreamChunk } from '../../providers/provider.interface.js';
import { bindAbortOnDisconnect, type AbortableRequest } from '../proxy-abort.helper.js';
import {
  buildTestContext,
  createFakeResponse,
  createProxyHarness,
} from './sse-proxy.test-helpers.js';

describe('ProxyService SSE streaming, AbortController & pre-TTFT failover', () => {
  it('supports non-streaming JSON responses and SSE streams ending with data: [DONE]', async () => {
    const provider: LlmProvider = {
      name: 'ollama',
      isConfigured: () => true,
      complete: async () => ({
        model: 'gpt-4o-mini',
        content: 'sync ok',
        finishReason: 'stop',
        promptTokens: 6,
        completionTokens: 2,
      }),
      async *stream() {
        yield { contentDelta: 'Hello ', finishReason: null };
        yield { contentDelta: 'world', finishReason: 'stop', promptTokens: 5, completionTokens: 2 };
      },
    };
    const { proxy, reconcileTokens } = createProxyHarness([provider]);
    const syncRes = createFakeResponse();
    const jsonOut = await proxy.handleNonStreaming(
      buildTestContext(new AbortController().signal, false),
      syncRes.res,
    );
    expect(jsonOut.choices[0]?.message.content).toBe('sync ok');
    expect(syncRes.headers.get('x-fluxgate-provider')).toBe('ollama');

    const { res, chunks, headers } = createFakeResponse();
    await proxy.handleStreaming(buildTestContext(new AbortController().signal, true), res);
    expect(headers.get('content-type')).toContain('text/event-stream');
    expect(chunks[0]).toMatch(/^data: \{.*"object":"chat\.completion\.chunk".*\}\n\n$/);
    expect(chunks[chunks.length - 1]).toBe('data: [DONE]\n\n');
    expect(reconcileTokens).toHaveBeenCalledWith(expect.objectContaining({ actualTokens: 7 }));
  });

  it('fails over pre-TTFT on 503 before flushing 200 headers', async () => {
    const downPrimary: LlmProvider = {
      name: 'ollama',
      isConfigured: () => true,
      complete: vi.fn(),
      stream: () => ({
        [Symbol.asyncIterator]: () => ({
          next: async () => {
            throw new ProviderError('ollama', 503, 'upstream down');
          },
        }),
      }),
    };
    const healthyFallback: LlmProvider = {
      name: 'chaos-mock',
      isConfigured: () => true,
      complete: vi.fn(),
      async *stream() {
        yield { contentDelta: 'fallback ok', finishReason: 'stop', promptTokens: 4, completionTokens: 2 };
      },
    };
    const { proxy, cb } = createProxyHarness([downPrimary, healthyFallback]);
    const { res, chunks, headers } = createFakeResponse();

    await proxy.handleStreaming(buildTestContext(new AbortController().signal), res);
    expect(headers.get('x-fluxgate-provider')).toBe('chaos-mock');
    expect(headers.get('x-fluxgate-failover')).toBe('true');
    expect(cb.getSnapshot('ollama').failureCount).toBe(1);
    expect(chunks.join('')).toContain('fallback ok');
  });

  it('aborts upstream provider on client disconnect and reconciles partial tokens in finally', async () => {
    const req: AbortableRequest = Object.assign(new EventEmitter(), { complete: false });
    const { res } = createFakeResponse();
    const { controller, cleanup } = bindAbortOnDisconnect(req, res);

    const provider: LlmProvider = {
      name: 'ollama',
      isConfigured: () => true,
      complete: vi.fn(),
      async *stream({ signal }): AsyncIterable<ProviderStreamChunk> {
        yield { contentDelta: 'partial', finishReason: null };
        res.emit('close');
        expect(signal.aborted).toBe(true);
        yield { contentDelta: 'ignored', finishReason: 'stop' };
      },
    };
    const { proxy, reconcileTokens } = createProxyHarness([provider]);
    await proxy.handleStreaming(buildTestContext(controller.signal), res);
    cleanup();

    expect(controller.signal.aborted).toBe(true);
    expect(reconcileTokens).toHaveBeenCalledTimes(1);
  });

  it('does not fail over on mid-stream error, emits terminal SSE error chunk, and reconciles tokens', async () => {
    const flakyPrimary: LlmProvider = {
      name: 'ollama',
      isConfigured: () => true,
      complete: vi.fn(),
      async *stream() {
        yield { contentDelta: 'first ', finishReason: null };
        throw new ProviderError('ollama', 500, 'mid-stream crash');
      },
    };
    const fallbackSpy = vi.fn();
    const fallback: LlmProvider = { name: 'chaos-mock', isConfigured: () => true, complete: vi.fn(), stream: fallbackSpy };
    const { proxy, cb, reconcileTokens } = createProxyHarness([flakyPrimary, fallback]);
    const { res, chunks } = createFakeResponse();

    await proxy.handleStreaming(buildTestContext(new AbortController().signal), res);
    expect(fallbackSpy).not.toHaveBeenCalled();
    expect(cb.getSnapshot('ollama').failureCount).toBe(1);
    expect(chunks.join('')).toContain('"finish_reason":"error"');
    expect(chunks[chunks.length - 1]).toBe('data: [DONE]\n\n');
    expect(reconcileTokens).toHaveBeenCalledTimes(1);
    expect(reconcileTokens.mock.calls[0]?.[0]).toMatchObject({ estimatedTokens: 100 });
    const actualMidStream = (reconcileTokens.mock.calls[0]?.[0] as { actualTokens: number }).actualTokens;
    expect(actualMidStream).toBeGreaterThan(0);
    expect(actualMidStream).toBeLessThan(100);
  });
});
