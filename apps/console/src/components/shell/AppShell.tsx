import { useState, type ReactNode } from 'react';
import type { GatewayTelemetryEvent, TelemetrySummary } from '@fluxgate/shared';
import type { StreamConnectionState } from '../../hooks/useTelemetryStream.js';
import { PageHeader } from './PageHeader.js';
import { ResourceSummaryStrip } from './ResourceSummaryStrip.js';
import { CONSOLE_NAV_ITEMS, ServiceSidebar, type ConsoleSectionId } from './ServiceSidebar.js';
import { TopNavBar } from './TopNavBar.js';

interface AppShellProps {
  activeSection: ConsoleSectionId;
  onSelectSection: (id: ConsoleSectionId) => void;
  connectionState: StreamConnectionState;
  demoEnabled: boolean;
  demoTicks: number;
  demoError: string | null;
  onToggleDemo: () => void;
  events: readonly GatewayTelemetryEvent[];
  summary: TelemetrySummary | undefined;
  isBurstRunning: boolean;
  onRefresh: () => void;
  onClearBuffer: () => void;
  onRunBurst: () => void;
  children: ReactNode;
}

export function AppShell(props: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const title = CONSOLE_NAV_ITEMS.find((i) => i.id === props.activeSection)?.breadcrumb ?? 'Monitoring & Request Logs';

  return (
    <div className="flex min-h-screen flex-col bg-[#f2f3f3] text-[#16191f]">
      <TopNavBar
        connectionState={props.connectionState} demoEnabled={props.demoEnabled}
        demoTicks={props.demoTicks} demoError={props.demoError} onToggleDemo={props.onToggleDemo}
      />
      <div className="flex flex-1">
        <ServiceSidebar
          activeSection={props.activeSection} collapsed={collapsed}
          onSelect={props.onSelectSection} onToggleCollapse={() => setCollapsed((v) => !v)}
        />
        <main className="min-w-0 flex-1 p-5">
          <PageHeader
            sectionTitle={title} isBurstRunning={props.isBurstRunning}
            onRefresh={props.onRefresh} onClearBuffer={props.onClearBuffer} onRunBurst={props.onRunBurst}
          />
          <ResourceSummaryStrip events={props.events} summary={props.summary} />
          {props.children}
        </main>
      </div>
    </div>
  );
}
