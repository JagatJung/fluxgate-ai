import { Module } from '@nestjs/common';
import { GatewayBenchmarksController } from './gateway-benchmarks.controller.js';
import { GatewayBenchmarksService } from './gateway-benchmarks.service.js';

@Module({
  controllers: [GatewayBenchmarksController],
  providers: [GatewayBenchmarksService],
  exports: [GatewayBenchmarksService],
})
export class GatewayBenchmarksModule {}
