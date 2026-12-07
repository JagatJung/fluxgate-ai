import type { ChaosMode, ProviderCircuitSnapshot } from '@fluxgate/shared';
import { CircuitStateBadge } from '../common/StatusBadge.js';

interface ProviderHealthCardProps {
  snapshot: ProviderCircuitSnapshot;
  isUpdating: boolean;
  onSetChaos: (mode: ChaosMode) => void;
}

const CHAOS_BUTTONS: ReadonlyArray<{ mode: ChaosMode; label: string }> = [
  { mode: 'none', label: 'Reset Healthy' },
  { mode: 'http_500', label: 'Inject 500 Outage' },
  { mode: 'http_429', label: 'Inject 429 Throttling' },
  { mode: 'latency_3000ms', label: 'Inject 3000ms Latency' },
];

function ChaosButtonGrid({
  activeMode, isUpdating, onSetChaos,
}: { activeMode: ChaosMode; isUpdating: boolean; onSetChaos: (mode: ChaosMode) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {CHAOS_BUTTONS.map((btn) => {
        const cls = activeMode === btn.mode
          ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
          : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800';
        return (
          <button key={btn.mode} type="button" disabled={isUpdating} onClick={() => onSetChaos(btn.mode)} className={`rounded border px-2 py-1.5 font-mono text-[11px] transition ${cls}`}>
            {btn.label}
          </button>
        );
      })}
    </div>
  );
}

export function ProviderHealthCard({ snapshot, isUpdating, onSetChaos }: ProviderHealthCardProps) {
  return (
    <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-sm font-semibold text-zinc-100">{snapshot.provider}</span>
        <CircuitStateBadge state={snapshot.state} />
      </div>
      <div className="space-y-1 font-mono text-xs text-zinc-400">
        <p>failures: <span className="text-zinc-200">{snapshot.failureCount}</span> · trips: <span className="text-zinc-200">{snapshot.consecutiveOpenTrips}</span></p>
        <p>chaos: <span className="text-amber-300">{snapshot.chaos.mode}</span></p>
      </div>
      <ChaosButtonGrid activeMode={snapshot.chaos.mode} isUpdating={isUpdating} onSetChaos={onSetChaos} />
    </div>
  );
}
