import { Logger } from '@nestjs/common';
import { Redis, type RedisOptions } from 'ioredis';

export function createRedisClient(redisUrl: string, options?: RedisOptions): Redis {
  const logger = new Logger('RedisClient');
  const client = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    ...options,
  });
  client.on('error', (err: Error) => {
    logger.warn(`Redis connection notice: ${err.message}`);
  });
  return client;
}
