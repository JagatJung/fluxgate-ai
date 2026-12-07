import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  IngestWebhookPayloadSchema,
  SemanticSearchRequestSchema,
  type IngestWebhookResponse,
  type SemanticSearchResponse,
} from '@fluxgate/shared';
import { parseOrBadRequest } from '../common/zod-validation.helper.js';
import { ApiKeyAuthGuard } from '../ratelimit/api-key-auth.guard.js';
import { GcraRateLimitGuard } from '../ratelimit/gcra-rate-limit.guard.js';
import { RateLimitHeaderInterceptor } from '../ratelimit/rate-limit-header.interceptor.js';
import { IngestService } from './ingest.service.js';

@Controller('v1')
export class IngestController {
  constructor(@Inject(IngestService) private readonly ingestService: IngestService) {}

  @Post('ingest/webhook')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ApiKeyAuthGuard, GcraRateLimitGuard)
  @UseInterceptors(RateLimitHeaderInterceptor)
  async handleWebhook(@Body() body: unknown): Promise<IngestWebhookResponse> {
    const payload = parseOrBadRequest(IngestWebhookPayloadSchema, body, 'ingest webhook payload');
    return this.ingestService.ingestWebhook(payload);
  }

  @Post('semantic-search')
  @HttpCode(HttpStatus.OK)
  async handleSemanticSearch(@Body() body: unknown): Promise<SemanticSearchResponse> {
    const payload = parseOrBadRequest(SemanticSearchRequestSchema, body, 'semantic search payload');
    return this.ingestService.semanticSearch(payload);
  }
}
