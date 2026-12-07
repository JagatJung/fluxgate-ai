import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { ChaosControlService } from './chaos-control.service.js';
import { ChaosMockAdapter } from './chaos-mock.adapter.js';
import { CircuitBreakerService } from './circuit-breaker.service.js';
import { OllamaAdapter } from './ollama.adapter.js';
import { OpenAIAdapter } from './openai.adapter.js';
import { LLM_PROVIDERS_TOKEN } from './provider.interface.js';
import { ProviderRouterService } from './provider-router.service.js';

@Module({
  controllers: [AdminController],
  providers: [
    ChaosControlService,
    OllamaAdapter,
    OpenAIAdapter,
    ChaosMockAdapter,
    {
      provide: LLM_PROVIDERS_TOKEN,
      inject: [OllamaAdapter, OpenAIAdapter, ChaosMockAdapter],
      useFactory: (
        ollama: OllamaAdapter,
        openai: OpenAIAdapter,
        chaosMock: ChaosMockAdapter,
      ) => [ollama, openai, chaosMock],
    },
    CircuitBreakerService,
    ProviderRouterService,
  ],
  exports: [
    ChaosControlService,
    CircuitBreakerService,
    ProviderRouterService,
    LLM_PROVIDERS_TOKEN,
  ],
})
export class ProvidersModule {}
