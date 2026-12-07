import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ChatCompletionRequest, ChatCompletionResponse } from '@fluxgate/shared';
import { AppConfigService } from '../config/config.service.js';
import type { GatewayHttpResponse } from '../proxy/proxy.types.js';
import { CacheNamespaceService } from './cache-namespace.service.js';
import { CacheStreamReplayer } from './cache-stream-replayer.service.js';
import { EMBEDDER_TOKEN, type Embedder } from './embedder.interface.js';
import {
  SemanticCacheRepository,
  type SemanticCacheHit,
  type SemanticCacheStore,
} from './semantic-cache.repository.js';

export type CacheLookupOutcome =
  | { status: 'HIT'; hit: SemanticCacheHit; cacheNamespace: string; promptText: string }
  | {
      status: 'MISS';
      cacheNamespace: string;
      promptText: string;
      embedding: number[] | null;
    }
  | { status: 'BYPASS'; bypassReason: string };

export interface CacheWriteBackInput {
  cacheNamespace: string;
  promptText: string;
  embedding: number[] | null;
  model: string;
  content: string;
  promptTokens: number;
  completionTokens: number;
}

@Injectable()
export class SemanticCacheService {
  private readonly logger = new Logger(SemanticCacheService.name);

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(EMBEDDER_TOKEN) private readonly embedder: Embedder,
    @Inject(CacheNamespaceService) private readonly namespaces: CacheNamespaceService,
    @Inject(SemanticCacheRepository) private readonly repository: SemanticCacheStore,
    @Inject(CacheStreamReplayer) private readonly replayer: CacheStreamReplayer,
  ) {}

  async lookup(params: {
    apiKeyId: string;
    request: ChatCompletionRequest;
    bypassHeader?: boolean | undefined;
    thresholdHeader?: number | undefined;
    signal: AbortSignal;
  }): Promise<CacheLookupOutcome> {
    const policy = this.namespaces.evaluate(params);
    if (!policy.cacheable) {
      return { status: 'BYPASS', bypassReason: policy.bypassReason ?? 'policy' };
    }
    let embedding: number[] | null = null;
    try {
      embedding = await this.embedder.embed(policy.promptText, params.signal);
      const hit = await this.repository.findTopMatch({
        cacheNamespace: policy.cacheNamespace,
        embedderModel: this.embedder.modelName,
        embedding,
        threshold: policy.threshold,
      });
      if (hit !== null) {
        return { status: 'HIT', hit, cacheNamespace: policy.cacheNamespace, promptText: policy.promptText };
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Semantic cache lookup skipped: ${msg}`);
    }
    return { status: 'MISS', cacheNamespace: policy.cacheNamespace, promptText: policy.promptText, embedding };
  }

  replayStreamingHit(
    requestId: string,
    requestedModel: string,
    hit: SemanticCacheHit,
    res: GatewayHttpResponse,
  ): void {
    this.replayer.replayStreaming(requestId, requestedModel, hit, res);
    this.incrementHitCountAsync(hit.id);
  }

  replayNonStreamingHit(
    requestId: string,
    requestedModel: string,
    hit: SemanticCacheHit,
    res: GatewayHttpResponse,
  ): ChatCompletionResponse {
    const response = this.replayer.replayNonStreaming(requestId, requestedModel, hit, res);
    this.incrementHitCountAsync(hit.id);
    return response;
  }

  writeBackAsync(input: CacheWriteBackInput): void {
    void this.persistWriteBack(input);
  }

  incrementHitCountAsync(id: string): void {
    void this.repository.incrementHitCount(id).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Semantic cache hit_count increment failed (${id}): ${msg}`);
    });
  }

  private async persistWriteBack(input: CacheWriteBackInput): Promise<void> {
    try {
      const embedding = input.embedding ?? (await this.embedder.embed(input.promptText));
      const expiresAt = new Date(Date.now() + this.config.all.CACHE_TTL_SECONDS * 1000);
      await this.repository.insertEntry({
        cacheNamespace: input.cacheNamespace,
        embedderModel: this.embedder.modelName,
        promptText: input.promptText,
        embedding,
        model: input.model,
        content: input.content,
        promptTokens: input.promptTokens,
        completionTokens: input.completionTokens,
        expiresAt,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Semantic cache writeback failed: ${msg}`);
    }
  }
}
