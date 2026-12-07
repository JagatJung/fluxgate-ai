import type { ChatCompletionRequest, FinishReason, ProviderName } from '@fluxgate/shared';

export const LLM_PROVIDERS_TOKEN = Symbol('LLM_PROVIDERS_TOKEN');

export interface ProviderCompletionInput {
  request: ChatCompletionRequest;
  signal: AbortSignal;
  requestId: string;
}

export interface ProviderStreamChunk {
  contentDelta: string;
  finishReason: FinishReason;
  promptTokens?: number | undefined;
  completionTokens?: number | undefined;
}

export interface ProviderCompletionResult {
  model: string;
  content: string;
  finishReason: FinishReason;
  promptTokens: number;
  completionTokens: number;
}

export interface LlmProvider {
  readonly name: ProviderName;
  isConfigured(): boolean;
  complete(input: ProviderCompletionInput): Promise<ProviderCompletionResult>;
  stream(input: ProviderCompletionInput): AsyncIterable<ProviderStreamChunk>;
}
