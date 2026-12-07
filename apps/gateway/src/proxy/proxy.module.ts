import { Module } from '@nestjs/common';
import { ProvidersModule } from '../providers/providers.module.js';
import { ProxyController } from './proxy.controller.js';
import { ProxyService } from './proxy.service.js';
import { PrismaRequestLogger, REQUEST_LOGGER_TOKEN } from './request-logger.service.js';
import { SseFormatter } from './sse-formatter.js';
import { TokenEstimator } from './token-estimator.js';

@Module({
  imports: [ProvidersModule],
  controllers: [ProxyController],
  providers: [
    SseFormatter,
    TokenEstimator,
    PrismaRequestLogger,
    {
      provide: REQUEST_LOGGER_TOKEN,
      useExisting: PrismaRequestLogger,
    },
    ProxyService,
  ],
  exports: [ProxyService, SseFormatter, TokenEstimator],
})
export class ProxyModule {}
