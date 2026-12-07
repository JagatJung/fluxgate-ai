import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import type { TelemetrySummary } from '@fluxgate/shared';
import { initSseResponse, type SseHeaderTarget } from '../common/sse-response.helper.js';
import { TelemetryBus } from './telemetry-bus.service.js';
import { TelemetryService } from './telemetry.service.js';

export interface TelemetrySseRequest {
  on(event: 'close', listener: () => void): unknown;
  off(event: 'close', listener: () => void): unknown;
}

export type TelemetrySseResponse = SseHeaderTarget & {
  writableEnded: boolean;
  write(chunk: string): boolean;
  on(event: 'close', listener: () => void): unknown;
  off(event: 'close', listener: () => void): unknown;
};

@Controller('v1/telemetry')
export class TelemetryController {
  constructor(
    @Inject(TelemetryBus) private readonly bus: TelemetryBus,
    @Inject(TelemetryService) private readonly telemetryService: TelemetryService,
  ) {}

  @Get('summary')
  async getSummary(@Query('limit') limitRaw?: string): Promise<TelemetrySummary> {
    const parsed = limitRaw !== undefined ? Number(limitRaw) : 50;
    const limit = Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 50;
    return this.telemetryService.getSummary(limit);
  }

  @Get('stream')
  streamTelemetry(@Req() req: TelemetrySseRequest, @Res() res: TelemetrySseResponse): void {
    initSseResponse(res);
    res.write(
      `data: ${JSON.stringify({ event: 'heartbeat', data: { ts: new Date().toISOString() } })}\n\n`,
    );

    const subscription = this.bus.stream$().subscribe((message) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(message)}\n\n`);
      }
    });
    const cleanup = (): void => {
      subscription.unsubscribe();
      req.off('close', cleanup);
      res.off('close', cleanup);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  }
}
