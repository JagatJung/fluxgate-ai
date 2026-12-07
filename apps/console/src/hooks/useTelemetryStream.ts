import { useCallback, useEffect, useRef, useState } from 'react';
import {
  TelemetrySseMessageSchema,
  type GatewayTelemetryEvent,
  type ProviderCircuitSnapshot,
  type ProviderName,
} from '@fluxgate/shared';
import { fetchTelemetrySummary, getTelemetryStreamUrl } from '../api/telemetry.api.js';

const MAX_ROWS = 200;
export type StreamConnectionState = 'connecting' | 'connected' | 'reconnecting';

export interface UseTelemetryStreamResult {
  events: readonly GatewayTelemetryEvent[];
  circuitOverrides: ReadonlyMap<ProviderName, ProviderCircuitSnapshot>;
  connectionState: StreamConnectionState;
  clearEvents: () => void;
}

function handleSsePayload(
  raw: string,
  onRequest: (evt: GatewayTelemetryEvent) => void,
  onCircuit: (snap: ProviderCircuitSnapshot) => void,
): void {
  try {
    const parsed = TelemetrySseMessageSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return;
    if (parsed.data.event === 'request_completed') onRequest(parsed.data.data);
    else if (parsed.data.event === 'circuit_transition') onCircuit(parsed.data.data);
  } catch {
    // Ignore malformed SSE keepalive frames
  }
}

function subscribeTelemetry(handlers: {
  onOpen: () => void;
  onRequest: (evt: GatewayTelemetryEvent) => void;
  onCircuit: (snap: ProviderCircuitSnapshot) => void;
  onDisconnect: () => void;
}): () => void {
  let active = true;
  let source: EventSource | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const connect = (): void => {
    if (!active) return;
    source = new EventSource(getTelemetryStreamUrl());
    source.onopen = () => { if (active) handlers.onOpen(); };
    source.onmessage = (evt) => handleSsePayload(evt.data, handlers.onRequest, handlers.onCircuit);
    source.onerror = () => {
      source?.close();
      if (!active) return;
      handlers.onDisconnect();
      timer = setTimeout(connect, 2000);
    };
  };
  connect();
  return () => { active = false; if (timer) clearTimeout(timer); source?.close(); };
}

export function useTelemetryStream(): UseTelemetryStreamResult {
  const [events, setEvents] = useState<GatewayTelemetryEvent[]>([]);
  const [circuitOverrides, setCircuitOverrides] = useState<Map<ProviderName, ProviderCircuitSnapshot>>(() => new Map());
  const [connectionState, setConnectionState] = useState<StreamConnectionState>('connecting');
  const queueRef = useRef<GatewayTelemetryEvent[]>([]);

  const flushQueue = useCallback(() => {
    if (queueRef.current.length === 0) return;
    const batch = queueRef.current;
    queueRef.current = [];
    setEvents((prev) => [...batch.reverse(), ...prev].slice(0, MAX_ROWS));
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchTelemetrySummary(50).then((s) => { if (mounted && s.recentLogs.length > 0) setEvents(s.recentLogs.slice(0, MAX_ROWS)); }).catch(() => undefined);
    const flushTimer = setInterval(flushQueue, 100);
    const stop = subscribeTelemetry({
      onOpen: () => setConnectionState('connected'),
      onRequest: (evt) => queueRef.current.push(evt),
      onCircuit: (snap) => setCircuitOverrides((prev) => new Map(prev).set(snap.provider, snap)),
      onDisconnect: () => setConnectionState('reconnecting'),
    });
    return () => { mounted = false; clearInterval(flushTimer); stop(); };
  }, [flushQueue]);

  return { events, circuitOverrides, connectionState, clearEvents: () => setEvents([]) };
}
