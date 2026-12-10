import { Inject, Injectable } from '@nestjs/common';
import type { ProviderName } from '@fluxgate/shared';
import { z } from 'zod';
import { AppConfigService } from '../config/config.service.js';
import { ChaosControlService } from './chaos-control.service.js';
import type {
  LlmProvider,
  ProviderCompletionInput,
  ProviderCompletionResult,
  ProviderStreamChunk,
} from './provider.interface.js';
import { parseJsonLine, postProviderJson, streamProviderLines } from './stream-reader.helper.js';

const OllamaChatChunkSchema = z.object({
  model: z.string().optional(),
  message: z.object({ role: z.string().optional(), content: z.string() }).optional(),
  done: z.boolean(),
  prompt_eval_count: z.number().int().nonnegative().optional(),
  eval_count: z.number().int().nonnegative().optional(),
});

function buildOllamaBody(input: ProviderCompletionInput, defaultModel: string, stream: boolean): string {
  return JSON.stringify({
    model: input.request.model === 'default' ? defaultModel : input.request.model,
    messages: input.request.messages.map((m) => ({ role: m.role, content: m.content ?? '' })),
    stream,
    options: { temperature: input.request.temperature, num_predict: input.request.max_tokens },
  });
}

function parseOllamaLine(line: string): ProviderStreamChunk | null {
  const parsed = OllamaChatChunkSchema.safeParse(parseJsonLine(line));
  if (!parsed.success) return null;
  return {
    contentDelta: parsed.data.message?.content ?? '',
    finishReason: parsed.data.done ? 'stop' : null,
    promptTokens: parsed.data.prompt_eval_count,
    completionTokens: parsed.data.eval_count,
  };
}

@Injectable()
export class OllamaAdapter implements LlmProvider {
  readonly name: ProviderName = 'ollama';

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(ChaosControlService) private readonly chaos: ChaosControlService,
  ) {}

  isConfigured(): boolean {
    return this.config.all.OLLAMA_BASE_URL.length > 0;
  }

  async complete(input: ProviderCompletionInput): Promise<ProviderCompletionResult> {
    await this.chaos.applyChaosIfActive(this.name, input.signal);
    const response = await this.postChat(input, false);
    const parsed = OllamaChatChunkSchema.parse(await response.json());
    return {
      model: parsed.model ?? input.request.model,
      content: parsed.message?.content ?? '',
      finishReason: 'stop',
      promptTokens: parsed.prompt_eval_count ?? 0,
      completionTokens: parsed.eval_count ?? 0,
    };
  }

  async *stream(input: ProviderCompletionInput): AsyncIterable<ProviderStreamChunk> {
    await this.chaos.applyChaosIfActive(this.name, input.signal);
    const response = await this.postChat(input, true);
    yield* streamProviderLines({ provider: this.name, response, signal: input.signal, parseLine: parseOllamaLine });
  }

  private postChat(input: ProviderCompletionInput, stream: boolean): Promise<globalThis.Response> {
    const url = `${this.config.all.OLLAMA_BASE_URL.replace(/\/$/, '')}/api/chat`;
    return postProviderJson({
      provider: this.name,
      url,
      body: buildOllamaBody(input, this.config.all.OLLAMA_CHAT_MODEL, stream),
      signal: input.signal,
      timeoutMs: this.config.all.UPSTREAM_TIMEOUT_MS,
    });
  }
}
