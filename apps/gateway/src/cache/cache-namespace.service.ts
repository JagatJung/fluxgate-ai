import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ChatCompletionRequest } from '@fluxgate/shared';
import { AppConfigService } from '../config/config.service.js';

export interface CachePolicyEvaluation {
  cacheable: boolean;
  bypassReason?: string | undefined;
  cacheNamespace: string;
  promptText: string;
  threshold: number;
}

export interface CacheRequestOptions {
  apiKeyId: string;
  request: ChatCompletionRequest;
  bypassHeader?: boolean | undefined;
  thresholdHeader?: number | undefined;
}

function buildCacheNamespace(apiKeyId: string, request: ChatCompletionRequest): string {
  const systemPrompt = request.messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content ?? '')
    .join('\n');
  const serialized = JSON.stringify([
    apiKeyId,
    request.model,
    systemPrompt,
    request.response_format ?? null,
  ]);
  return createHash('sha256').update(serialized).digest('hex');
}

function detectBypassReason(
  opts: CacheRequestOptions,
  nonSystemMessages: ChatCompletionRequest['messages'],
): string | undefined {
  if (opts.bypassHeader === true) return 'header_bypass';
  if (opts.request.temperature !== undefined && opts.request.temperature > 0.7) {
    return 'high_temperature';
  }
  if (opts.request.tools !== undefined && opts.request.tools.length > 0) return 'tools_present';
  if (nonSystemMessages.length !== 1 || nonSystemMessages[0]?.role !== 'user') {
    return 'multi_turn_history';
  }
  const promptContent = nonSystemMessages[0].content?.trim() ?? '';
  return promptContent.length === 0 ? 'empty_prompt' : undefined;
}

@Injectable()
export class CacheNamespaceService {
  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

  evaluate(opts: CacheRequestOptions): CachePolicyEvaluation {
    const cacheNamespace = buildCacheNamespace(opts.apiKeyId, opts.request);
    const threshold = opts.thresholdHeader ?? this.config.all.CACHE_SIMILARITY_THRESHOLD;
    const nonSystemMessages = opts.request.messages.filter((message) => message.role !== 'system');
    const promptText = nonSystemMessages[0]?.content?.trim() ?? '';
    const bypassReason = detectBypassReason(opts, nonSystemMessages);
    return {
      cacheable: bypassReason === undefined,
      bypassReason,
      cacheNamespace,
      promptText,
      threshold,
    };
  }
}
