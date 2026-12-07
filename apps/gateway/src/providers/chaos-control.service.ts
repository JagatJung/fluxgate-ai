import { Injectable } from '@nestjs/common';
import {
  ProviderNameSchema,
  type AdminChaosUpdate,
  type ChaosMode,
  type ProviderChaosConfig,
  type ProviderName,
} from '@fluxgate/shared';
import { ProviderError } from './provider-error.js';
import { abortableDelay } from './stream-reader.helper.js';

const DEFAULT_CHAOS: ProviderChaosConfig = {
  mode: 'none',
  failureRate: 1,
  latencyMs: 0,
};

function modeToStatus(mode: ChaosMode): number | null {
  switch (mode) {
    case 'http_500':
      return 500;
    case 'http_429':
      return 429;
    case 'http_503':
      return 503;
    case 'none':
    case 'latency_3000ms':
      return null;
  }
}

@Injectable()
export class ChaosControlService {
  private readonly configs = new Map<ProviderName, ProviderChaosConfig>();

  constructor() {
    for (const provider of ProviderNameSchema.options) {
      this.configs.set(provider, { ...DEFAULT_CHAOS });
    }
  }

  getConfig(provider: ProviderName): ProviderChaosConfig {
    return { ...(this.configs.get(provider) ?? DEFAULT_CHAOS) };
  }

  updateConfig(update: AdminChaosUpdate): ProviderChaosConfig {
    const nextLatency =
      update.latencyMs ?? (update.mode === 'latency_3000ms' ? 3000 : 0);
    const next: ProviderChaosConfig = {
      mode: update.mode,
      failureRate: update.failureRate ?? 1,
      latencyMs: nextLatency,
    };
    this.configs.set(update.provider, next);
    return { ...next };
  }

  async applyChaosIfActive(
    provider: ProviderName,
    signal: AbortSignal,
    randomFn: () => number = Math.random,
  ): Promise<void> {
    const cfg = this.getConfig(provider);
    if (cfg.latencyMs > 0) {
      await abortableDelay(cfg.latencyMs, signal);
    }
    const status = modeToStatus(cfg.mode);
    if (status === null) {
      return;
    }
    if (cfg.failureRate >= 1 || randomFn() < cfg.failureRate) {
      throw new ProviderError(provider, status, `Injected chaos fault (${cfg.mode})`, cfg.mode);
    }
  }
}
