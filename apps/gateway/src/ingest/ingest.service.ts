import { Inject, Injectable } from '@nestjs/common';
import type {
  IngestWebhookPayload,
  IngestWebhookResponse,
  SemanticSearchRequest,
  SemanticSearchResponse,
} from '@fluxgate/shared';
import { EMBEDDER_TOKEN, type Embedder } from '../cache/embedder.interface.js';
import {
  PrismaCmsDocumentRepository,
  type CmsDocumentStore,
} from './cms-document.repository.js';

@Injectable()
export class IngestService {
  constructor(
    @Inject(EMBEDDER_TOKEN) private readonly embedder: Embedder,
    @Inject(PrismaCmsDocumentRepository) private readonly repository: CmsDocumentStore,
  ) {}

  async ingestWebhook(payload: IngestWebhookPayload): Promise<IngestWebhookResponse> {
    const documentText = `${payload.title}\n\n${payload.content}`;
    const embedding = await this.embedder.embed(documentText);
    const saved = await this.repository.upsertDocument({
      id: payload.id,
      slug: payload.slug,
      title: payload.title,
      content: payload.content,
      embedderModel: this.embedder.modelName,
      embedding,
      metadata: payload.metadata,
    });
    return {
      id: saved.id,
      slug: saved.slug,
      embedderModel: this.embedder.modelName,
      dimensions: this.embedder.dimensions,
      status: 'indexed',
    };
  }

  async semanticSearch(req: SemanticSearchRequest): Promise<SemanticSearchResponse> {
    const startMs = performance.now();
    const embedding = await this.embedder.embed(req.query);
    const results = await this.repository.searchSimilar({
      embedderModel: this.embedder.modelName,
      embedding,
      topK: req.topK ?? 5,
      minSimilarity: req.minSimilarity ?? 0.35,
    });
    return {
      query: req.query,
      embedderModel: this.embedder.modelName,
      results,
      latencyMs: Number((performance.now() - startMs).toFixed(2)),
    };
  }
}
