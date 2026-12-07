import { describe, expect, it } from 'vitest';
import type { ProviderChaosConfig } from '@fluxgate/shared';
import { CircuitBreakerStateMachine } from '../circuit-breaker.state-machine.js';

const NO_CHAOS: ProviderChaosConfig = { mode: 'none', failureRate: 1, latencyMs: 0 };

describe('CircuitBreakerStateMachine', () => {
  it('prunes failures outside rolling window before tripping OPEN', () => {
    let now = 10_000;
    const machine = new CircuitBreakerStateMachine('ollama', {
      failureThreshold: 3,
      failureWindowMs: 5_000,
      baseBackoffMs: 2_000,
      maxBackoffMs: 16_000,
      nowFn: () => now,
      randomFn: () => 1,
    });

    machine.recordFailure('err 1');
    now += 3_000;
    machine.recordFailure('err 2');
    now += 3_000; // err 1 (10_000) is now outside [11_000, 16_000]
    machine.recordFailure('err 3');

    const snap = machine.getSnapshot(NO_CHAOS);
    expect(snap.state).toBe('CLOSED');
    expect(snap.failureCount).toBe(2);

    now += 500;
    machine.recordFailure('err 4');
    expect(machine.getSnapshot(NO_CHAOS).state).toBe('OPEN');
  });

  it('transitions CLOSED -> OPEN -> HALF-OPEN -> CLOSED with single-probe lock', () => {
    let now = 1_000;
    const machine = new CircuitBreakerStateMachine('openai', {
      failureThreshold: 2,
      failureWindowMs: 10_000,
      baseBackoffMs: 4_000,
      maxBackoffMs: 32_000,
      nowFn: () => now,
      randomFn: () => 1,
    });

    machine.recordFailure('503');
    machine.recordFailure('503');
    expect(machine.canAttempt()).toBe(false);
    expect(machine.getSnapshot(NO_CHAOS).nextAttemptAtMs).toBe(5_000);

    now = 5_000;
    expect(machine.canAttempt()).toBe(true);
    expect(machine.getSnapshot(NO_CHAOS).state).toBe('HALF-OPEN');
    expect(machine.canAttempt()).toBe(false);

    machine.recordSuccess();
    const recovered = machine.getSnapshot(NO_CHAOS);
    expect(recovered.state).toBe('CLOSED');
    expect(recovered.consecutiveOpenTrips).toBe(0);
    expect(recovered.failureCount).toBe(0);
  });

  it('applies jittered exponential backoff capped at maxBackoffMs on repeated HALF-OPEN failure', () => {
    let now = 0;
    let rand = 0; // min multiplier = 0.5
    const machine = new CircuitBreakerStateMachine('chaos-mock', {
      failureThreshold: 1,
      failureWindowMs: 10_000,
      baseBackoffMs: 1_000,
      maxBackoffMs: 3_000,
      nowFn: () => now,
      randomFn: () => rand,
    });

    machine.recordFailure('fail 1');
    expect(machine.getSnapshot(NO_CHAOS).nextAttemptAtMs).toBe(500); // 1000 * 0.5

    now = 500;
    expect(machine.canAttempt()).toBe(true);
    rand = 1; // max multiplier = 1.0, 2x base = 2000
    machine.recordFailure('fail 2');
    expect(machine.getSnapshot(NO_CHAOS).nextAttemptAtMs).toBe(2_500);

    now = 2_500;
    expect(machine.canAttempt()).toBe(true);
    rand = 1; // 4x base = 4000 -> capped at 3000
    machine.recordFailure('fail 3');
    expect(machine.getSnapshot(NO_CHAOS).nextAttemptAtMs).toBe(5_500);
  });
});
