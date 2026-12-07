import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { AppConfigService } from '../config/config.service.js';
import {
  API_KEY_LOOKUP_TOKEN,
  ApiKeyAuthGuard,
  PrismaApiKeyLookup,
} from './api-key-auth.guard.js';
import { FixedWindowBaselineService } from './fixed-window-baseline.service.js';
import { GcraRateLimitGuard } from './gcra-rate-limit.guard.js';
import { GcraRateLimiterService } from './gcra-rate-limiter.service.js';
import { RateLimitHeaderInterceptor } from './rate-limit-header.interceptor.js';
import { RATE_LIMITER_TOKEN, REDIS_CLIENT_TOKEN } from './ratelimit.interface.js';
import { createRedisClient } from './redis/redis-client.factory.js';
import { RedisLuaScriptLoader } from './redis/redis-lua-loader.service.js';

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT_TOKEN,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): Redis => createRedisClient(config.redisUrl),
    },
    RedisLuaScriptLoader,
    GcraRateLimiterService,
    FixedWindowBaselineService,
    {
      provide: RATE_LIMITER_TOKEN,
      useExisting: GcraRateLimiterService,
    },
    PrismaApiKeyLookup,
    {
      provide: API_KEY_LOOKUP_TOKEN,
      useExisting: PrismaApiKeyLookup,
    },
    ApiKeyAuthGuard,
    GcraRateLimitGuard,
    RateLimitHeaderInterceptor,
  ],
  exports: [
    REDIS_CLIENT_TOKEN,
    RedisLuaScriptLoader,
    GcraRateLimiterService,
    FixedWindowBaselineService,
    RATE_LIMITER_TOKEN,
    API_KEY_LOOKUP_TOKEN,
    ApiKeyAuthGuard,
    GcraRateLimitGuard,
    RateLimitHeaderInterceptor,
  ],
})
export class RateLimitModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT_TOKEN) private readonly redis: Redis) {}

  async onModuleDestroy(): Promise<void> {
    if (this.redis.status !== 'end' && this.redis.status !== 'wait') {
      await this.redis.quit();
    }
  }
}
