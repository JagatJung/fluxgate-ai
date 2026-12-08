import { useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GatewayTelemetryEvent, ProviderCircuitSnapshot, ProviderName } from '@fluxgate/shared';
import { triggerBurstCompare } from './api/gateway-controls.api.js';
import { fetchTelemetrySummary } from './api/telemetry.api.js';
import { BenchmarksPanel } from './components/benchmarks/BenchmarksPanel.js';
import { CacheInspectorPanel } from './components/cache/CacheInspectorPanel.js';
import { ChaosPanel } from './components/chaos/ChaosPanel.js';
import { GcraPanel } from './components/gcra/GcraPanel.js';
import { AppShell } from './components/shell/AppShell.js';
import type { ConsoleSectionId } from './components/shell/ServiceSidebar.js';
import { SwaggerPanel } from './components/swagger/SwaggerPanel.js';
import { WaterfallPanel } from './components/waterfall/WaterfallPanel.js';
import { useDemoMode } from './hooks/useDemoMode.js';
import { useTelemetryStream } from './hooks/useTelemetryStream.js';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 1000 } },
});

function SectionContent(props: {
  section: ConsoleSectionId;
  events: readonly GatewayTelemetryEvent[];
  circuitOverrides: ReadonlyMap<ProviderName, ProviderCircuitSnapshot>;
}) {
  if (props.section === 'monitoring') return <WaterfallPanel events={props.events} />;
  if (props.section === 'swagger') return <SwaggerPanel />;
  if (props.section === 'gcra') return <GcraPanel />;
  if (props.section === 'cache') return <CacheInspectorPanel />;
  if (props.section === 'chaos') return <ChaosPanel circuitOverrides={props.circuitOverrides} />;
  return <BenchmarksPanel />;
}

function ConsoleShell() {
  const [section, setSection] = useState<ConsoleSectionId>('monitoring');
  const qc = useQueryClient();
  const stream = useTelemetryStream();
  const demo = useDemoMode();
  const summaryQuery = useQuery({ queryKey: ['telemetry-summary'], queryFn: () => fetchTelemetrySummary(50), refetchInterval: 4000 });
  const burstMutation = useMutation({
    mutationFn: () => triggerBurstCompare({ totalRequests: 50, burstLimit: 15 }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['telemetry-summary'] }),
  });

  return (
    <AppShell
      activeSection={section} onSelectSection={setSection} connectionState={stream.connectionState}
      demoEnabled={demo.enabled} demoTicks={demo.tickCount} demoError={demo.lastError}
      onToggleDemo={demo.toggle} events={stream.events} summary={summaryQuery.data}
      isBurstRunning={burstMutation.isPending} onRefresh={() => void qc.invalidateQueries()}
      onClearBuffer={stream.clearEvents} onRunBurst={() => burstMutation.mutate()}
    >
      <SectionContent section={section} events={stream.events} circuitOverrides={stream.circuitOverrides} />
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConsoleShell />
    </QueryClientProvider>
  );
}
