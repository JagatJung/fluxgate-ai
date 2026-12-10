import { Inject, Injectable } from '@nestjs/common';
import {
  ChatCompletionChunkSchema,
  ChatCompletionResponseSchema,
  type ProviderName,
} from '@fluxgate/shared';
import { AppConfigService } from '../config/config.service.js';
import { ChaosControlService } from './chaos-control.service.js';
import type {
  LlmProvider,
  ProviderCompletionInput,
  ProviderCompletionResult,
  ProviderStreamChunk,
} from './provider.interface.js';
import { parseJsonLine, postProviderJson, streamProviderLines } from './stream-reader.helper.js';

function buildOpenAiPayload(input: ProviderCompletionInput, defaultModel: string, stream: boolean): string {
  return JSON.stringify({
    ...input.request,
    model: input.request.model === 'default' ? defaultModel : input.request.model,
    stream,
    ...(stream ? { stream_options: { include_usage: true } } : {}),
  });
}

function parseOpenAiSseLine(line: string): ProviderStreamChunk | 'done' | null {
  if (!line.startsWith('data:')) return null;
  const payload = line.slice('data:'.length).trim();
  if (payload === '[DONE]') return 'done';
  const parsed = ChatCompletionChunkSchema.safeParse(parseJsonLine(payload));
  if (!parsed.success) return null;
  const choice = parsed.data.choices[0];
  return {
    contentDelta: choice?.delta.content ?? '',
    finishReason: choice?.finish_reason ?? null,
    promptTokens: parsed.data.usage?.prompt_tokens,
    completionTokens: parsed.data.usage?.completion_tokens,
  };
}

@Injectable()
export class OpenAIAdapter implements LlmProvider {
  readonly name: ProviderName = 'openai';

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(ChaosControlService) private readonly chaos: ChaosControlService,
  ) {}

  isConfigured(): boolean {
    return this.config.all.OPENAI_API_KEY.trim().length > 0;
  }

  async complete(input: ProviderCompletionInput): Promise<ProviderCompletionResult> {
    await this.chaos.applyChaosIfActive(this.name, input.signal);
    const response = await this.postCompletions(input, false);
    const parsed = ChatCompletionResponseSchema.parse(await response.json());
    const firstChoice = parsed.choices[0];
    return {
      model: parsed.model,
      content: firstChoice?.message.content ?? '',
      finishReason: firstChoice?.finish_reason ?? 'stop',
      promptTokens: parsed.usage.prompt_tokens,
      completionTokens: parsed.usage.completion_tokens,
    };
  }

  async *stream(input: ProviderCompletionInput): AsyncIterable<ProviderStreamChunk> {
    await this.chaos.applyChaosIfActive(this.name, input.signal);
    const response = await this.postCompletions(input, true);
    yield* streamProviderLines({ provider: this.name, response, signal: input.signal, parseLine: parseOpenAiSseLine });
  }

  private postCompletions(input: ProviderCompletionInput, stream: boolean): Promise<globalThis.Response> {
    const base = this.config.all.OPENAI_BASE_URL.replace(/\/$/, '');
    return postProviderJson({
      provider: this.name,
      url: `${base}/chat/completions`,
      body: buildOpenAiPayload(input, this.config.all.OPENAI_DEFAULT_MODEL, stream),
      signal: input.signal,
      timeoutMs: this.config.all.UPSTREAM_TIMEOUT_MS,
      headers: { authorization: `Bearer ${this.config.all.OPENAI_API_KEY}` },
    });
  }
}
