import type {
  CircuitState,
  ProviderChaosConfig,
  ProviderCircuitSnapshot,
  ProviderName,
} from '@fluxgate/shared';

export interface CircuitBreakerOptions {
  failureThreshold: number;
  failureWindowMs: number;
  baseBackoffMs: number;
  maxBackoffMs: number;
  nowFn?: (() => number) | undefined;
  randomFn?: (() => number) | undefined;
}

export class CircuitBreakerStateMachine {
  private state: CircuitState = 'CLOSED';
  private failureTimestamps: number[] = [];
  private consecutiveOpenTrips = 0;
  private openedAtMs: number | null = null;
  private nextAttemptAtMs: number | null = null;
  private lastError: string | null = null;
  private halfOpenProbeInFlight = false;

  private readonly nowFn: () => number;
  private readonly randomFn: () => number;

  constructor(
    private readonly provider: ProviderName,
    private readonly options: CircuitBreakerOptions,
  ) {
    this.nowFn = options.nowFn ?? Date.now;
    this.randomFn = options.randomFn ?? Math.random;
  }

  canAttempt(): boolean {
    const now = this.nowFn();
    this.syncCooldown(now);
    if (this.state === 'CLOSED') {
      return true;
    }
    if (this.state === 'OPEN' || this.halfOpenProbeInFlight) {
      return false;
    }
    this.halfOpenProbeInFlight = true;
    return true;
  }

  recordSuccess(): void {
    this.state = 'CLOSED';
    this.failureTimestamps = [];
    this.consecutiveOpenTrips = 0;
    this.openedAtMs = null;
    this.nextAttemptAtMs = null;
    this.lastError = null;
    this.halfOpenProbeInFlight = false;
  }

  recordFailure(errorMessage: string): void {
    const now = this.nowFn();
    this.syncCooldown(now);
    this.lastError = errorMessage;
    this.halfOpenProbeInFlight = false;
    this.pruneWindow(now);
    this.failureTimestamps.push(now);

    if (this.state === 'HALF-OPEN' || this.failureTimestamps.length >= this.options.failureThreshold) {
      this.tripOpen(now);
    }
  }

  releaseHalfOpenProbe(): void {
    if (this.state === 'HALF-OPEN') {
      this.halfOpenProbeInFlight = false;
    }
  }

  getSnapshot(chaos: ProviderChaosConfig): ProviderCircuitSnapshot {
    const now = this.nowFn();
    this.syncCooldown(now);
    this.pruneWindow(now);
    return {
      provider: this.provider,
      state: this.state,
      failureCount: this.failureTimestamps.length,
      consecutiveOpenTrips: this.consecutiveOpenTrips,
      openedAtMs: this.openedAtMs,
      nextAttemptAtMs: this.nextAttemptAtMs,
      lastError: this.lastError,
      chaos,
    };
  }

  private syncCooldown(now: number): void {
    if (this.state === 'OPEN' && this.nextAttemptAtMs !== null && now >= this.nextAttemptAtMs) {
      this.state = 'HALF-OPEN';
      this.halfOpenProbeInFlight = false;
    }
  }

  private pruneWindow(now: number): void {
    const cutoff = now - this.options.failureWindowMs;
    this.failureTimestamps = this.failureTimestamps.filter((ts) => ts >= cutoff);
  }

  private tripOpen(now: number): void {
    this.state = 'OPEN';
    this.consecutiveOpenTrips += 1;
    this.openedAtMs = now;
    const expDelay = Math.min(
      this.options.maxBackoffMs,
      this.options.baseBackoffMs * Math.pow(2, this.consecutiveOpenTrips - 1),
    );
    const jitterMultiplier = 0.5 + 0.5 * this.randomFn();
    this.nextAttemptAtMs = now + Math.round(expDelay * jitterMultiplier);
  }
}
