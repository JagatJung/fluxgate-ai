import { lazy, Suspense, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GatewayTelemetryEvent, ProviderCircuitSnapshot, ProviderName } from '@fluxgate/shared';
import { triggerBurstCompare } from './api/gateway-controls.api.js';
import { fetchTelemetrySummary } from './api/telemetry.api.js';
import { AppShell } from './components/shell/AppShell.js';
import type { ConsoleSectionId } from './components/shell/ServiceSidebar.js';
import { WaterfallPanel } from './components/waterfall/WaterfallPanel.js';
import { useDemoMode } from './hooks/useDemoMode.js';
import { useTelemetryStream } from './hooks/useTelemetryStream.js';

const SwaggerPanel = lazy(() => import('./components/swagger/SwaggerPanel.js').then((m) => ({ default: m.SwaggerPanel })));
const GcraPanel = lazy(() => import('./components/gcra/GcraPanel.js').then((m) => ({ default: m.GcraPanel })));
const CacheInspectorPanel = lazy(() => import('./components/cache/CacheInspectorPanel.js').then((m) => ({ default: m.CacheInspectorPanel })));
const ChaosPanel = lazy(() => import('./components/chaos/ChaosPanel.js').then((m) => ({ default: m.ChaosPanel })));
const BenchmarksPanel = lazy(() => import('./components/benchmarks/BenchmarksPanel.js').then((m) => ({ default: m.BenchmarksPanel })));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 2000 } },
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
  const summaryQuery = useQuery({ queryKey: ['telemetry-summary'], queryFn: () => fetchTelemetrySummary(50), refetchInterval: 10_000 });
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
      <Suspense fallback={<div className="aws-panel p-4 text-[12px] text-[#545b64]">Loading section...</div>}>
        <SectionContent section={section} events={stream.events} circuitOverrides={stream.circuitOverrides} />
      </Suspense>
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
