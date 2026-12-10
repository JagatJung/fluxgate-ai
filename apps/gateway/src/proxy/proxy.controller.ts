import {
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ChatCompletionRequestSchema, ProviderNameSchema, type ProviderName } from '@fluxgate/shared';
import type { Request, Response } from 'express';
import { parseOrBadRequest } from '../common/zod-validation.helper.js';
import { ApiKeyAuthGuard } from '../ratelimit/api-key-auth.guard.js';
import { GcraRateLimitGuard } from '../ratelimit/gcra-rate-limit.guard.js';
import { RateLimitHeaderInterceptor } from '../ratelimit/rate-limit-header.interceptor.js';
import type { RequestGatewayState } from '../ratelimit/ratelimit.interface.js';
import { getRequestState } from '../ratelimit/request-context.store.js';
import { bindAbortOnDisconnect } from './proxy-abort.helper.js';
import { ProxyService } from './proxy.service.js';
import type { ProxyExecutionContext } from './proxy.types.js';

function readHeader(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

function parsePreferredProvider(val: string | string[] | undefined): ProviderName | undefined {
  const raw = readHeader(val);
  if (raw === undefined) return undefined;
  const parsed = ProviderNameSchema.safeParse(raw.trim());
  return parsed.success ? parsed.data : undefined;
}

function parseThresholdHeader(val: string | string[] | undefined): number | undefined {
  const raw = readHeader(val);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : undefined;
}

function buildExecutionContext(
  req: Request,
  state: RequestGatewayState,
  signal: AbortSignal,
): ProxyExecutionContext {
  if (state.apiKey === undefined) {
    throw new Error('Request state missing authenticated API key.');
  }
  const parsedRequest =
    state.parsedRequest ??
    parseOrBadRequest(ChatCompletionRequestSchema, req.body, 'chat completion payload');
  const bypassRaw = readHeader(req.headers['x-cache-bypass']);
  return {
    requestId: state.requestId,
    apiKeyId: state.apiKey.id,
    policy: state.apiKey.policy,
    estimatedTokens: state.estimatedTokens ?? 1,
    gcraMs: state.gcraMs,
    rateLimitRemaining: state.rateLimitDecision?.remainingRps ?? null,
    request: parsedRequest,
    preferredProvider: parsePreferredProvider(req.headers['x-fluxgate-provider']),
    cacheBypass: bypassRaw?.toLowerCase() === 'true',
    cacheThreshold: parseThresholdHeader(req.headers['x-cache-threshold']),
    signal,
  };
}

@Controller('v1/chat')
export class ProxyController {
  constructor(@Inject(ProxyService) private readonly proxyService: ProxyService) {}

  @Post('completions')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ApiKeyAuthGuard, GcraRateLimitGuard)
  @UseInterceptors(RateLimitHeaderInterceptor)
  async createChatCompletion(@Req() req: Request, @Res() res: Response): Promise<void> {
    const state = getRequestState(req);
    if (state === undefined) {
      throw new Error('Gateway request state not initialized.');
    }
    const { controller, cleanup } = bindAbortOnDisconnect(req, res);
    const execCtx = buildExecutionContext(req, state, controller.signal);

    try {
      if (execCtx.request.stream === true) {
        await this.proxyService.handleStreaming(execCtx, res);
        return;
      }
      const result = await this.proxyService.handleNonStreaming(execCtx, res);
      res.status(HttpStatus.OK).json(result);
    } finally {
      cleanup();
    }
  }
}
