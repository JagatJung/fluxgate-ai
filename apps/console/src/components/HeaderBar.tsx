import { Activity, Play, Square } from 'lucide-react';
import type { StreamConnectionState } from '../hooks/useTelemetryStream.js';

interface HeaderBarProps {
  connectionState: StreamConnectionState;
  demoEnabled: boolean;
  demoTicks: number;
  demoError: string | null;
  onToggleDemo: () => void;
}

function ConnectionBadge({ state }: { state: StreamConnectionState }) {
  const cls =
    state === 'connected'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
      : 'border-amber-500/30 bg-amber-500/10 text-amber-400';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {state === 'connected' ? 'SSE LIVE' : state.toUpperCase()}
    </span>
  );
}

function HeaderBrand() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
        <Activity className="h-5 w-5" />
      </div>
      <div>
        <h1 className="text-base font-semibold tracking-tight text-zinc-100">FluxGate AI Console</h1>
        <p className="font-mono text-xs text-zinc-400">GCRA · pgvector HNSW · Circuit Breaker SSE</p>
      </div>
    </div>
  );
}

export function HeaderBar({ connectionState, demoEnabled, demoTicks, demoError, onToggleDemo }: HeaderBarProps) {
  const btnCls = demoEnabled
    ? 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25';
  return (
    <header className="border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <HeaderBrand />
        <div className="flex items-center gap-3">
          {demoError && <span className="font-mono text-xs text-rose-400">{demoError}</span>}
          <ConnectionBadge state={connectionState} />
          <button type="button" onClick={onToggleDemo} className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition ${btnCls}`}>
            {demoEnabled ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {demoEnabled ? `Stop Demo (${demoTicks})` : 'Interactive Demo Mode'}
          </button>
        </div>
      </div>
    </header>
  );
}
