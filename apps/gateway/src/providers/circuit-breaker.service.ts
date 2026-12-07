import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  ProviderNameSchema,
  type CircuitState,
  type ProviderCircuitSnapshot,
  type ProviderName,
} from '@fluxgate/shared';
import { AppConfigService } from '../config/config.service.js';
import { TelemetryBus } from '../telemetry/telemetry-bus.service.js';
import { ChaosControlService } from './chaos-control.service.js';
import { CircuitBreakerStateMachine } from './circuit-breaker.state-machine.js';
import { toProviderError, type ProviderError } from './provider-error.js';

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private readonly machines = new Map<ProviderName, CircuitBreakerStateMachine>();

  constructor(
    @Inject(AppConfigService) config: AppConfigService,
    @Inject(ChaosControlService) private readonly chaos: ChaosControlService,
    @Optional() @Inject(TelemetryBus) private readonly telemetryBus?: TelemetryBus,
  ) {
    const options = {
      failureThreshold: config.all.CIRCUIT_FAILURE_THRESHOLD,
      failureWindowMs: config.all.CIRCUIT_FAILURE_WINDOW_MS,
      baseBackoffMs: config.all.CIRCUIT_BASE_BACKOFF_MS,
      maxBackoffMs: config.all.CIRCUIT_MAX_BACKOFF_MS,
    };
    for (const provider of ProviderNameSchema.options) {
      this.machines.set(provider, new CircuitBreakerStateMachine(provider, options));
    }
  }

  canAttempt(provider: ProviderName): boolean {
    return this.getMachine(provider).canAttempt();
  }

  recordSuccess(provider: ProviderName): void {
    const machine = this.getMachine(provider);
    const prevState = machine.getSnapshot(this.chaos.getConfig(provider)).state;
    machine.recordSuccess();
    if (prevState !== 'CLOSED') {
      this.logger.log(`Circuit transition [${provider}]: ${prevState} -> CLOSED`);
      this.telemetryBus?.publishCircuitTransition(this.getSnapshot(provider));
    }
  }

  recordFailure(provider: ProviderName, errorMessage: string): void {
    const machine = this.getMachine(provider);
    const prevState = machine.getSnapshot(this.chaos.getConfig(provider)).state;
    machine.recordFailure(errorMessage);
    const nextSnap = machine.getSnapshot(this.chaos.getConfig(provider));
    if (prevState !== nextSnap.state) {
      this.logger.warn(`Circuit transition [${provider}]: ${prevState} -> ${nextSnap.state}`);
      this.telemetryBus?.publishCircuitTransition(nextSnap);
    }
  }

  releaseProbe(provider: ProviderName): void {
    this.getMachine(provider).releaseHalfOpenProbe();
  }

  recordOutcomeError(provider: ProviderName, error: unknown, signal: AbortSignal): ProviderError {
    const provErr = toProviderError(provider, error);
    if (signal.aborted || provErr.statusCode === 499) {
      this.releaseProbe(provider);
    } else {
      this.recordFailure(provider, provErr.message);
    }
    return provErr;
  }

  getState(provider: ProviderName): CircuitState {
    return this.getSnapshot(provider).state;
  }

  getSnapshot(provider: ProviderName): ProviderCircuitSnapshot {
    return this.getMachine(provider).getSnapshot(this.chaos.getConfig(provider));
  }

  getAllSnapshots(): ProviderCircuitSnapshot[] {
    return ProviderNameSchema.options.map((name) => this.getSnapshot(name));
  }

  private getMachine(provider: ProviderName): CircuitBreakerStateMachine {
    const machine = this.machines.get(provider);
    if (machine === undefined) {
      throw new Error(`Unknown provider circuit breaker: ${provider}`);
    }
    return machine;
  }
}
