import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { GatewayTelemetryEvent } from '@fluxgate/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelemetryBus } from '../telemetry/telemetry-bus.service.js';

export const REQUEST_LOGGER_TOKEN = Symbol('REQUEST_LOGGER_TOKEN');

export interface GatewayRequestLogger {
  logAsync(event: GatewayTelemetryEvent): void;
}

@Injectable()
export class PrismaRequestLogger implements GatewayRequestLogger {
  private readonly logger = new Logger(PrismaRequestLogger.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(TelemetryBus) private readonly telemetryBus?: TelemetryBus,
  ) {}

  logAsync(event: GatewayTelemetryEvent): void {
    this.telemetryBus?.publishRequest(event);
    void this.persist(event);
  }

  private async persist(event: GatewayTelemetryEvent): Promise<void> {
    if (!this.prisma.isAvailable) {
      return;
    }
    try {
      await this.prisma.requestLog.create({
        data: {
          requestId: event.requestId,
          apiKeyId: event.apiKeyId,
          model: event.model,
          provider: event.provider,
          statusCode: event.statusCode,
          ttftMs: Math.round(event.ttftMs),
          totalLatencyMs: Math.round(event.totalLatencyMs),
          promptTokens: event.promptTokens,
          completionTokens: event.completionTokens,
          totalTokens: event.totalTokens,
          cacheStatus: event.cacheStatus,
          cacheSimilarity: event.cacheSimilarity,
          circuitState: event.circuitState,
          failoverOccurred: event.failoverOccurred,
          errorCode: event.errorCode,
        },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Async request_logs write skipped/failed (${event.requestId}): ${msg}`);
    }
  }
}
