import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { EMBEDDING_DIMENSIONS, l2NormalizeVector } from '../common/vector-sql.helper.js';
import { AppConfigService } from '../config/config.service.js';
import type { Embedder } from './embedder.interface.js';

const OllamaEmbeddingResponseSchema = z.object({
  embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS),
});

@Injectable()
export class OllamaEmbedder implements Embedder {
  readonly dimensions = EMBEDDING_DIMENSIONS;

  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

  get modelName(): string {
    return this.config.all.OLLAMA_EMBED_MODEL;
  }

  async embed(text: string, signal?: AbortSignal): Promise<number[]> {
    const baseUrl = this.config.all.OLLAMA_BASE_URL.replace(/\/$/, '');
    const response = await fetch(`${baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.modelName, prompt: text }),
      ...(signal !== undefined ? { signal } : {}),
    });
    if (!response.ok) {
      throw new Error(`Ollama embeddings HTTP ${response.status}: ${response.statusText}`);
    }
    const parsed = OllamaEmbeddingResponseSchema.parse(await response.json());
    return l2NormalizeVector(parsed.embedding);
  }
}
