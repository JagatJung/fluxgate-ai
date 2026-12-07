import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ProviderName } from '@fluxgate/shared';
import { AppConfigService } from '../config/config.service.js';
import { CircuitBreakerService } from './circuit-breaker.service.js';
import { LLM_PROVIDERS_TOKEN, type LlmProvider } from './provider.interface.js';

@Injectable()
export class ProviderRouterService {
  private readonly providerMap = new Map<ProviderName, LlmProvider>();

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(CircuitBreakerService) private readonly circuitBreaker: CircuitBreakerService,
    @Inject(LLM_PROVIDERS_TOKEN) providers: readonly LlmProvider[],
  ) {
    for (const provider of providers) {
      this.providerMap.set(provider.name, provider);
    }
  }

  getCandidateOrder(preferred?: ProviderName): ProviderName[] {
    const baseOrder: ProviderName[] =
      this.config.gatewayMode === 'demo'
        ? ['chaos-mock', 'openai', 'ollama']
        : ['ollama', 'openai', 'chaos-mock'];
    if (preferred === undefined) {
      return baseOrder;
    }
    return [preferred, ...baseOrder.filter((name) => name !== preferred)];
  }

  selectEligibleProviders(preferred?: ProviderName): LlmProvider[] {
    const eligible: LlmProvider[] = [];
    for (const name of this.getCandidateOrder(preferred)) {
      const provider = this.providerMap.get(name);
      if (provider === undefined || !provider.isConfigured()) {
        continue;
      }
      if (this.circuitBreaker.canAttempt(name)) {
        eligible.push(provider);
      }
    }
    if (eligible.length === 0) {
      throw new HttpException(
        {
          error: {
            message: 'All configured upstream LLM providers have OPEN circuits.',
            type: 'service_unavailable_error',
            param: null,
            code: 'all_circuits_open',
          },
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return eligible;
  }
}
