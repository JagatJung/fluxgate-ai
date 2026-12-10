import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private connected = false;

  get isAvailable(): boolean {
    return this.connected;
  }

  async onModuleInit(): Promise<void> {
    if (!process.env['DATABASE_URL']) {
      this.logger.warn('DATABASE_URL not configured; database persistence disabled.');
      return;
    }
    try {
      await this.$connect();
      this.connected = true;
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Database connection deferred or unavailable on boot: ${msg}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.connected) return;
    this.connected = false;
    await this.$disconnect();
  }
}
