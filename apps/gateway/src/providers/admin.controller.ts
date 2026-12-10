import { Body, Controller, Get, Inject, Post, UseGuards } from '@nestjs/common';
import {
  AdminChaosUpdateSchema,
  type AdminProvidersResponse,
  type ProviderCircuitSnapshot,
} from '@fluxgate/shared';
import { AdminAuthGuard } from '../common/admin-auth.guard.js';
import { parseOrBadRequest } from '../common/zod-validation.helper.js';
import { ChaosControlService } from './chaos-control.service.js';
import { CircuitBreakerService } from './circuit-breaker.service.js';

@Controller('admin')
@UseGuards(AdminAuthGuard)
export class AdminController {
  constructor(
    @Inject(CircuitBreakerService) private readonly circuitBreaker: CircuitBreakerService,
    @Inject(ChaosControlService) private readonly chaos: ChaosControlService,
  ) {}

  @Get('providers')
  getProviders(): AdminProvidersResponse {
    return {
      providers: this.circuitBreaker.getAllSnapshots(),
      timestamp: new Date().toISOString(),
    };
  }

  @Post('chaos')
  updateChaos(@Body() body: unknown): ProviderCircuitSnapshot {
    const update = parseOrBadRequest(
      AdminChaosUpdateSchema,
      body,
      'chaos configuration',
      'invalid_chaos_payload',
    );
    this.chaos.updateConfig(update);
    return this.circuitBreaker.getSnapshot(update.provider);
  }
}
