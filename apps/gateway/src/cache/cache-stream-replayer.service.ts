import { Inject, Injectable } from '@nestjs/common';
import type { ChatCompletionResponse } from '@fluxgate/shared';
import { initSseResponse } from '../common/sse-response.helper.js';
import type { GatewayHttpResponse } from '../proxy/proxy.types.js';
import { SseFormatter } from '../proxy/sse-formatter.js';
import type { SemanticCacheHit } from './semantic-cache.repository.js';

function sliceForSse(content: string): string[] {
  if (content.length === 0) return [''];
  const chunks: string[] = [];
  for (let i = 0; i < content.length; i += 24) {
    chunks.push(content.slice(i, i + 24));
  }
  return chunks;
}

@Injectable()
export class CacheStreamReplayer {
  constructor(@Inject(SseFormatter) private readonly sse: SseFormatter) {}

  replayStreaming(
    requestId: string,
    requestedModel: string,
    hit: SemanticCacheHit,
    res: GatewayHttpResponse,
  ): void {
    const created = Math.floor(Date.now() / 1000);
    initSseResponse(res, {
      'X-Cache-Status': 'HIT',
      'X-Cache-Similarity': hit.similarity.toFixed(4),
    });
    const parts = sliceForSse(hit.responsePayload.content);
    for (let i = 0; i < parts.length; i += 1) {
      res.write(
        this.sse.formatChunk({
          id: requestId,
          created,
          model: requestedModel,
          content: parts[i],
          includeRole: i === 0,
          finishReason: i === parts.length - 1 ? 'stop' : null,
        }),
      );
    }
    res.write(this.sse.formatDone());
    res.end();
  }

  replayNonStreaming(
    requestId: string,
    requestedModel: string,
    hit: SemanticCacheHit,
    res: GatewayHttpResponse,
  ): ChatCompletionResponse {
    res.setHeader('X-Cache-Status', 'HIT');
    res.setHeader('X-Cache-Similarity', hit.similarity.toFixed(4));
    return this.sse.formatCompletionJson({
      id: requestId,
      created: Math.floor(Date.now() / 1000),
      model: requestedModel,
      content: hit.responsePayload.content,
      finishReason: 'stop',
      promptTokens: hit.promptTokens,
      completionTokens: hit.completionTokens,
    });
  }
}
