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

const L1_CACHE_MAX_ENTRIES = 256;
const L1_CACHE_TTL_MS = 30_000;
const PRUNE_INTERVAL_MS = 300_000;

export type CacheLookupOutcome =
  | { status: 'HIT'; hit: SemanticCacheHit; cacheNamespace: string; promptText: string }
  | { status: 'MISS'; cacheNamespace: string; promptText: string; embedding: number[] | null }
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

interface L1CacheEntry {
  hit: SemanticCacheHit;
  expiresAtMs: number;
}

@Injectable()
export class SemanticCacheService {
  private readonly logger = new Logger(SemanticCacheService.name);
  private readonly l1Cache = new Map<string, L1CacheEntry>();
  private lastPrunedAtMs = 0;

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
    const l1Hit = this.readL1(policy.cacheNamespace, policy.promptText);
    if (l1Hit !== null) {
      return { status: 'HIT', hit: l1Hit, cacheNamespace: policy.cacheNamespace, promptText: policy.promptText };
    }
    return this.lookupVectorStore(policy.cacheNamespace, policy.promptText, policy.threshold, params.signal);
  }

  replayStreamingHit(requestId: string, requestedModel: string, hit: SemanticCacheHit, res: GatewayHttpResponse): void {
    this.replayer.replayStreaming(requestId, requestedModel, hit, res);
    this.incrementHitCountAsync(hit.id);
  }

  replayNonStreamingHit(
    requestId: string, requestedModel: string, hit: SemanticCacheHit, res: GatewayHttpResponse,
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

  private async lookupVectorStore(
    cacheNamespace: string, promptText: string, threshold: number, signal: AbortSignal,
  ): Promise<CacheLookupOutcome> {
    let embedding: number[] | null = null;
    try {
      embedding = await this.embedder.embed(promptText, signal);
      const hit = await this.repository.findTopMatch({
        cacheNamespace, embedderModel: this.embedder.modelName, embedding, threshold,
      });
      if (hit !== null) {
        this.writeL1(cacheNamespace, promptText, hit);
        return { status: 'HIT', hit, cacheNamespace, promptText };
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Semantic cache lookup skipped: ${msg}`);
    }
    return { status: 'MISS', cacheNamespace, promptText, embedding };
  }

  private l1Key(cacheNamespace: string, promptText: string): string {
    return `${cacheNamespace}:${this.embedder.modelName}:${promptText}`;
  }

  private readL1(cacheNamespace: string, promptText: string): SemanticCacheHit | null {
    const key = this.l1Key(cacheNamespace, promptText);
    const entry = this.l1Cache.get(key);
    if (entry === undefined) return null;
    if (entry.expiresAtMs <= Date.now()) {
      this.l1Cache.delete(key);
      return null;
    }
    return entry.hit;
  }

  private writeL1(cacheNamespace: string, promptText: string, hit: SemanticCacheHit): void {
    if (this.l1Cache.size >= L1_CACHE_MAX_ENTRIES) {
      const oldest = this.l1Cache.keys().next().value;
      if (oldest !== undefined) this.l1Cache.delete(oldest);
    }
    this.l1Cache.set(this.l1Key(cacheNamespace, promptText), {
      hit,
      expiresAtMs: Date.now() + L1_CACHE_TTL_MS,
    });
  }

  private async persistWriteBack(input: CacheWriteBackInput): Promise<void> {
    try {
      const embedding = input.embedding ?? (await this.embedder.embed(input.promptText));
      const expiresAt = new Date(Date.now() + this.config.all.CACHE_TTL_SECONDS * 1000);
      await this.repository.insertEntry({
        cacheNamespace: input.cacheNamespace, embedderModel: this.embedder.modelName,
        promptText: input.promptText, embedding, model: input.model, content: input.content,
        promptTokens: input.promptTokens, completionTokens: input.completionTokens, expiresAt,
      });
      this.maybePruneExpired();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Semantic cache writeback failed: ${msg}`);
    }
  }

  private maybePruneExpired(): void {
    const now = Date.now();
    if (now - this.lastPrunedAtMs < PRUNE_INTERVAL_MS || this.repository.pruneExpired === undefined) return;
    this.lastPrunedAtMs = now;
    void this.repository.pruneExpired().catch(() => undefined);
  }
}
