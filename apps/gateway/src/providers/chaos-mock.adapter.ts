import { Inject, Injectable } from '@nestjs/common';
import type { ProviderName } from '@fluxgate/shared';
import { estimatePromptTokens } from '../ratelimit/token-estimate.helper.js';
import { ChaosControlService } from './chaos-control.service.js';
import type {
  LlmProvider,
  ProviderCompletionInput,
  ProviderCompletionResult,
  ProviderStreamChunk,
} from './provider.interface.js';
import { abortableDelay } from './stream-reader.helper.js';

const DEFAULT_TOKENS = [
  'FluxGate ',
  'AI ',
  'gateway ',
  'processed ',
  'your ',
  'request ',
  'via ',
  'ChaosMock.',
];

@Injectable()
export class ChaosMockAdapter implements LlmProvider {
  readonly name: ProviderName = 'chaos-mock';

  constructor(@Inject(ChaosControlService) private readonly chaos: ChaosControlService) {}

  isConfigured(): boolean {
    return true;
  }

  async complete(input: ProviderCompletionInput): Promise<ProviderCompletionResult> {
    await this.chaos.applyChaosIfActive(this.name, input.signal);
    await abortableDelay(15, input.signal);
    const promptTokens = estimatePromptTokens(input.request.messages);
    const content = DEFAULT_TOKENS.join('');
    return {
      model: input.request.model,
      content,
      finishReason: 'stop',
      promptTokens,
      completionTokens: DEFAULT_TOKENS.length,
    };
  }

  async *stream(input: ProviderCompletionInput): AsyncIterable<ProviderStreamChunk> {
    await this.chaos.applyChaosIfActive(this.name, input.signal);
    const promptTokens = estimatePromptTokens(input.request.messages);
    const limit = Math.min(input.request.max_tokens ?? DEFAULT_TOKENS.length, DEFAULT_TOKENS.length);
    for (let i = 0; i < limit; i += 1) {
      await abortableDelay(12, input.signal);
      const token = DEFAULT_TOKENS[i] ?? '';
      const isLast = i === limit - 1;
      yield {
        contentDelta: token,
        finishReason: isLast ? 'stop' : null,
        promptTokens: isLast ? promptTokens : undefined,
        completionTokens: isLast ? limit : undefined,
      };
    }
  }
}
