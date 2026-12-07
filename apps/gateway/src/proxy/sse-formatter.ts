import { Injectable } from '@nestjs/common';
import type {
  ChatCompletionChunk,
  ChatCompletionResponse,
  FinishReason,
  TokenUsage,
} from '@fluxgate/shared';

export interface SseChunkParams {
  id: string;
  created: number;
  model: string;
  content?: string | undefined;
  includeRole?: boolean | undefined;
  finishReason: FinishReason;
  usage?: TokenUsage | null | undefined;
}

@Injectable()
export class SseFormatter {
  formatChunk(params: SseChunkParams): string {
    const delta: ChatCompletionChunk['choices'][number]['delta'] = {};
    if (params.includeRole) {
      delta.role = 'assistant';
    }
    if (params.content !== undefined && params.content.length > 0) {
      delta.content = params.content;
    }
    const payload: ChatCompletionChunk = {
      id: params.id,
      object: 'chat.completion.chunk',
      created: params.created,
      model: params.model,
      choices: [{ index: 0, delta, finish_reason: params.finishReason }],
      ...(params.usage !== undefined ? { usage: params.usage } : {}),
    };
    return `data: ${JSON.stringify(payload)}\n\n`;
  }

  formatErrorChunk(params: {
    id: string;
    created: number;
    model: string;
    message: string;
    code: string;
  }): string {
    const payload = {
      id: params.id,
      object: 'chat.completion.chunk',
      created: params.created,
      model: params.model,
      choices: [{ index: 0, delta: {}, finish_reason: 'error' as const }],
      error: {
        message: params.message,
        type: 'server_error',
        param: null,
        code: params.code,
      },
    };
    return `data: ${JSON.stringify(payload)}\n\n`;
  }

  formatDone(): string {
    return 'data: [DONE]\n\n';
  }

  formatCompletionJson(params: {
    id: string;
    created: number;
    model: string;
    content: string;
    finishReason: FinishReason;
    promptTokens: number;
    completionTokens: number;
  }): ChatCompletionResponse {
    return {
      id: params.id,
      object: 'chat.completion',
      created: params.created,
      model: params.model,
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: params.content },
          finish_reason: params.finishReason,
        },
      ],
      usage: {
        prompt_tokens: params.promptTokens,
        completion_tokens: params.completionTokens,
        total_tokens: params.promptTokens + params.completionTokens,
      },
    };
  }
}
