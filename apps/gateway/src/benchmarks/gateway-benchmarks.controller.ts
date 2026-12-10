import { Body, Controller, HttpCode, HttpStatus, Inject, Post, UseGuards } from '@nestjs/common';
import {
  BenchmarkRunRequestSchema,
  BurstComparisonRequestSchema,
  CacheInspectRequestSchema,
  type BenchmarkReport,
  type BurstComparisonResult,
  type CacheInspectResponse,
} from '@fluxgate/shared';
import { AdminAuthGuard } from '../common/admin-auth.guard.js';
import { parseOrBadRequest } from '../common/zod-validation.helper.js';
import { GatewayBenchmarksService } from './gateway-benchmarks.service.js';

@Controller('admin')
@UseGuards(AdminAuthGuard)
export class GatewayBenchmarksController {
  constructor(@Inject(GatewayBenchmarksService) private readonly service: GatewayBenchmarksService) {}

  @Post('burst-compare')
  @HttpCode(HttpStatus.OK)
  runBurstCompare(@Body() body: unknown): Promise<BurstComparisonResult> {
    const payload = parseOrBadRequest(BurstComparisonRequestSchema, body ?? {}, 'burst comparison');
    return this.service.runBurstComparison(payload);
  }

  @Post('cache/inspect')
  @HttpCode(HttpStatus.OK)
  inspectCache(@Body() body: unknown): Promise<CacheInspectResponse> {
    const payload = parseOrBadRequest(CacheInspectRequestSchema, body, 'cache inspect');
    return this.service.inspectCacheMatch(payload);
  }

  @Post('benchmarks/run')
  @HttpCode(HttpStatus.OK)
  runBenchmark(@Body() body: unknown): Promise<BenchmarkReport> {
    const payload = parseOrBadRequest(BenchmarkRunRequestSchema, body, 'benchmark run');
    return this.service.runBenchmarkScenario(payload);
  }
}
