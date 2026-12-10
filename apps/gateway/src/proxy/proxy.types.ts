import type { CacheStatus, ChatCompletionRequest, ProviderName, RateLimitPolicy } from '@fluxgate/shared';
import type { SseWritableResponse } from '../common/sse-response.helper.js';
import type { LlmProvider, ProviderStreamChunk } from '../providers/provider.interface.js';

export type GatewayHttpResponse = SseWritableResponse;

export interface ProxyExecutionContext {
  requestId: string;
  apiKeyId: string;
  policy: RateLimitPolicy;
  estimatedTokens: number;
  gcraMs?: number | undefined;
  rateLimitRemaining: number | null;
  request: ChatCompletionRequest;
  preferredProvider?: ProviderName | undefined;
  cacheBypass?: boolean | undefined;
  cacheThreshold?: number | undefined;
  signal: AbortSignal;
}

export interface ActiveStreamHandle {
  provider: LlmProvider;
  iterator: AsyncIterator<ProviderStreamChunk>;
  firstChunk: ProviderStreamChunk | null;
  failoverOccurred: boolean;
}

export interface StreamPumpResult {
  emittedText: string;
  reportedPrompt: number | undefined;
  reportedCompletion: number | undefined;
  errorCode: string | null;
}

export interface UsageLogMeta {
  provider: ProviderName | null;
  statusCode: number;
  startMs: number;
  ttftMs: number;
  promptTokens: number;
  completionTokens: number;
  reconcileActualTokens?: number | undefined;
  cacheStatus: CacheStatus;
  cacheSimilarity: number | null;
  failoverOccurred: boolean;
  errorCode: string | null;
  phaseTimings?:
    | {
        gcraMs: number;
        cacheLookupMs: number;
        upstreamTtftMs: number;
      }
    | undefined;
}
