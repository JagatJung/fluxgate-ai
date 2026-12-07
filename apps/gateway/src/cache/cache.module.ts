import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../config/config.service.js';
import { SseFormatter } from '../proxy/sse-formatter.js';
import { CacheNamespaceService } from './cache-namespace.service.js';
import { CacheStreamReplayer } from './cache-stream-replayer.service.js';
import { EMBEDDER_TOKEN, type Embedder } from './embedder.interface.js';
import { HashEmbedder } from './hash-embedder.service.js';
import { OllamaEmbedder } from './ollama-embedder.service.js';
import { SemanticCacheRepository } from './semantic-cache.repository.js';
import { SemanticCacheService } from './semantic-cache.service.js';

@Global()
@Module({
  providers: [
    SseFormatter,
    HashEmbedder,
    OllamaEmbedder,
    {
      provide: EMBEDDER_TOKEN,
      inject: [AppConfigService, HashEmbedder, OllamaEmbedder],
      useFactory: (
        config: AppConfigService,
        hashEmbedder: HashEmbedder,
        ollamaEmbedder: OllamaEmbedder,
      ): Embedder => {
        if (config.gatewayMode === 'demo' || config.all.EMBEDDER_MODE === 'hash') {
          return hashEmbedder;
        }
        return ollamaEmbedder;
      },
    },
    CacheNamespaceService,
    SemanticCacheRepository,
    CacheStreamReplayer,
    SemanticCacheService,
  ],
  exports: [
    EMBEDDER_TOKEN,
    HashEmbedder,
    OllamaEmbedder,
    CacheNamespaceService,
    SemanticCacheRepository,
    CacheStreamReplayer,
    SemanticCacheService,
  ],
})
export class CacheModule {}
