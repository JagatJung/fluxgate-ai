import { Inject, Injectable } from '@nestjs/common';
import type { RateLimitPolicy } from '@fluxgate/shared';
import type { EnvConfig } from './env.schema.js';

export const ENV_CONFIG_TOKEN = Symbol('ENV_CONFIG_TOKEN');

@Injectable()
export class AppConfigService {
  constructor(@Inject(ENV_CONFIG_TOKEN) private readonly config: EnvConfig) {}

  get all(): EnvConfig {
    return this.config;
  }

  get port(): number {
    return this.config.PORT;
  }

  get redisUrl(): string {
    return this.config.REDIS_URL;
  }

  get gatewayMode(): 'local' | 'demo' {
    return this.config.GATEWAY_MODE;
  }

  get defaultRateLimitPolicy(): RateLimitPolicy {
    return {
      rpsLimit: this.config.DEFAULT_RATE_LIMIT_RPS,
      rpsBurst: this.config.DEFAULT_RATE_LIMIT_BURST_RPS,
      tpmLimit: this.config.DEFAULT_RATE_LIMIT_TPM,
      tpmBurst: this.config.DEFAULT_RATE_LIMIT_BURST_TPM,
    };
  }
}
