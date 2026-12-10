import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { AppConfigService } from './config/config.service.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.enableShutdownHooks();
  const config = app.get(AppConfigService);
  app.enableCors({ origin: config.all.CORS_ORIGIN });
  await app.listen(config.port);
  Logger.log(`FluxGate Gateway listening on port ${config.port}`, 'Bootstrap');
}

bootstrap().catch((err: unknown) => {
  Logger.error('Gateway bootstrap failed', err instanceof Error ? err.stack : String(err));
  process.exit(1);
});
