import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeaderBar } from './components/HeaderBar.js';
import { TabNav, type ConsoleTabId } from './components/TabNav.js';
import { BenchmarksPanel } from './components/benchmarks/BenchmarksPanel.js';
import { CacheInspectorPanel } from './components/cache/CacheInspectorPanel.js';
import { ChaosPanel } from './components/chaos/ChaosPanel.js';
import { GcraPanel } from './components/gcra/GcraPanel.js';
import { WaterfallPanel } from './components/waterfall/WaterfallPanel.js';
import { useDemoMode } from './hooks/useDemoMode.js';
import { useTelemetryStream } from './hooks/useTelemetryStream.js';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 1000 } },
});

function ConsoleShell() {
  const [tab, setTab] = useState<ConsoleTabId>('waterfall');
  const stream = useTelemetryStream();
  const demo = useDemoMode();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <HeaderBar
        connectionState={stream.connectionState}
        demoEnabled={demo.enabled}
        demoTicks={demo.tickCount}
        demoError={demo.lastError}
        onToggleDemo={demo.toggle}
      />
      <TabNav activeTab={tab} onSelect={setTab} />
      <main className="mx-auto max-w-7xl px-6 py-6">
        {tab === 'waterfall' && <WaterfallPanel events={stream.events} onClear={stream.clearEvents} />}
        {tab === 'gcra' && <GcraPanel />}
        {tab === 'cache' && <CacheInspectorPanel />}
        {tab === 'chaos' && <ChaosPanel circuitOverrides={stream.circuitOverrides} />}
        {tab === 'benchmarks' && <BenchmarksPanel />}
      </main>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConsoleShell />
    </QueryClientProvider>
  );
}
