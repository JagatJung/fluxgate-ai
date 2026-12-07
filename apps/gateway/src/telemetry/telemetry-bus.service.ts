import { Injectable } from '@nestjs/common';
import type {
  GatewayTelemetryEvent,
  ProviderCircuitSnapshot,
  TelemetrySseMessage,
} from '@fluxgate/shared';
import { interval, map, merge, type Observable, Subject } from 'rxjs';

const MAX_BUFFER_SIZE = 200;

@Injectable()
export class TelemetryBus {
  private readonly subject = new Subject<TelemetrySseMessage>();
  private readonly recentEvents: GatewayTelemetryEvent[] = [];

  publishRequest(event: GatewayTelemetryEvent): void {
    this.recentEvents.unshift(event);
    if (this.recentEvents.length > MAX_BUFFER_SIZE) {
      this.recentEvents.length = MAX_BUFFER_SIZE;
    }
    this.subject.next({ event: 'request_completed', data: event });
  }

  publishCircuitTransition(snapshot: ProviderCircuitSnapshot): void {
    this.subject.next({ event: 'circuit_transition', data: snapshot });
  }

  getRecentEvents(): readonly GatewayTelemetryEvent[] {
    return this.recentEvents;
  }

  stream$(heartbeatMs = 15000): Observable<TelemetrySseMessage> {
    const heartbeats$ = interval(heartbeatMs).pipe(
      map(
        (): TelemetrySseMessage => ({
          event: 'heartbeat',
          data: { ts: new Date().toISOString() },
        }),
      ),
    );
    return merge(this.subject.asObservable(), heartbeats$);
  }
}
