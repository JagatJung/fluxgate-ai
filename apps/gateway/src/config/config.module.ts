import { Global, Module } from '@nestjs/common';
import { AppConfigService, ENV_CONFIG_TOKEN } from './config.service.js';
import { parseEnvConfig } from './env.schema.js';

@Global()
@Module({
  providers: [
    {
      provide: ENV_CONFIG_TOKEN,
      useFactory: () => parseEnvConfig(process.env),
    },
    AppConfigService,
  ],
  exports: [ENV_CONFIG_TOKEN, AppConfigService],
})
export class AppConfigModule {}
