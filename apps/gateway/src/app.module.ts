import { Module } from '@nestjs/common';
import { GatewayBenchmarksModule } from './benchmarks/gateway-benchmarks.module.js';
import { CacheModule } from './cache/cache.module.js';
import { AppConfigModule } from './config/config.module.js';
import { HealthController } from './health/health.controller.js';
import { IngestModule } from './ingest/ingest.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { ProxyModule } from './proxy/proxy.module.js';
import { RateLimitModule } from './ratelimit/ratelimit.module.js';
import { TelemetryModule } from './telemetry/telemetry.module.js';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    RateLimitModule,
    TelemetryModule,
    CacheModule,
    IngestModule,
    ProvidersModule,
    ProxyModule,
    GatewayBenchmarksModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
