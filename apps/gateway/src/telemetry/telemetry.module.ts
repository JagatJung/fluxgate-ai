import { Global, Module } from '@nestjs/common';
import { TelemetryBus } from './telemetry-bus.service.js';
import { TelemetryController } from './telemetry.controller.js';
import { TelemetryService } from './telemetry.service.js';

@Global()
@Module({
  controllers: [TelemetryController],
  providers: [TelemetryBus, TelemetryService],
  exports: [TelemetryBus, TelemetryService],
})
export class TelemetryModule {}
