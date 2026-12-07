import { Injectable } from '@nestjs/common';
import type { ChatCompletionRequest } from '@fluxgate/shared';
import {
  estimatePromptTokens,
  estimateRequestTokensForLimit,
  estimateTextTokens,
} from '../ratelimit/token-estimate.helper.js';

@Injectable()
export class TokenEstimator {
  estimatePrompt(messages: ChatCompletionRequest['messages']): number {
    return estimatePromptTokens(messages);
  }

  estimateReservation(request: ChatCompletionRequest): number {
    return estimateRequestTokensForLimit(request);
  }

  estimateText(text: string): number {
    return estimateTextTokens(text);
  }

  resolveCompletionTokens(emittedText: string, upstreamReported?: number): number {
    if (upstreamReported !== undefined && upstreamReported >= 0) {
      return upstreamReported;
    }
    return this.estimateText(emittedText);
  }
}
