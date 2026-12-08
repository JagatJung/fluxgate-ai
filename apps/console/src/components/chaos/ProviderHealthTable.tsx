import type { ChaosMode, ProviderCircuitSnapshot, ProviderName } from '@fluxgate/shared';
import { CircuitStateBadge } from '../common/StatusBadge.js';

interface ProviderHealthTableProps {
  providers: readonly ProviderCircuitSnapshot[];
  isUpdating: boolean;
  onSetChaos: (provider: ProviderName, mode: ChaosMode) => void;
}

const MODEL_MAP: Record<ProviderName, string> = {
  openai: 'gpt-4o-mini',
  ollama: 'llama3.2',
  'chaos-mock': 'chaos-mock-v1',
};

const CHAOS_ACTIONS: ReadonlyArray<{ mode: ChaosMode; label: string }> = [
  { mode: 'http_500', label: 'Inject 500' },
  { mode: 'http_429', label: 'Inject 429' },
  { mode: 'latency_3000ms', label: 'Inject 3s Delay' },
  { mode: 'none', label: 'Reset' },
];

function ChaosButtonsCell({ snapshot, isUpdating, onSetChaos }: {
  snapshot: ProviderCircuitSnapshot; isUpdating: boolean; onSetChaos: (mode: ChaosMode) => void;
}) {
  return (
    <td className="px-3 py-2">
      <div className="flex flex-wrap gap-1.5">
        {CHAOS_ACTIONS.map((btn) => {
          const active = snapshot.chaos.mode === btn.mode && btn.mode !== 'none';
          const cls = active ? 'border-[#d13212] bg-[#fdf3f1] text-[#d13212]' : 'border-[#d5dbdb] bg-white text-[#16191f] hover:bg-[#fafafa]';
          return (
            <button key={btn.mode} type="button" disabled={isUpdating} onClick={() => onSetChaos(btn.mode)} className={`h-[24px] rounded-[2px] border px-2 font-mono text-[11px] font-semibold ${cls}`}>
              {btn.label}
            </button>
          );
        })}
      </div>
    </td>
  );
}

function ProviderRow({ snapshot, isUpdating, onSetChaos }: {
  snapshot: ProviderCircuitSnapshot; isUpdating: boolean; onSetChaos: (mode: ChaosMode) => void;
}) {
  const latencyLabel = snapshot.chaos.mode === 'latency_3000ms' ? '3000 ms' : '0 ms';
  return (
    <tr className="hover:bg-[#fafafa]">
      <td className="px-3 py-2 font-semibold text-[#16191f]">{snapshot.provider}</td>
      <td className="px-3 py-2 text-[#545b64]">{MODEL_MAP[snapshot.provider]}</td>
      <td className="px-3 py-2"><CircuitStateBadge state={snapshot.state} /></td>
      <td className="px-3 py-2 text-[#16191f]">{snapshot.failureCount} / {snapshot.consecutiveOpenTrips}</td>
      <td className="px-3 py-2 text-[#545b64]">{latencyLabel}</td>
      <ChaosButtonsCell snapshot={snapshot} isUpdating={isUpdating} onSetChaos={onSetChaos} />
    </tr>
  );
}

export function ProviderHealthTable({ providers, isUpdating, onSetChaos }: ProviderHealthTableProps) {
  return (
    <div className="overflow-x-auto rounded-[2px] border border-[#d5dbdb] bg-white">
      <table className="w-full border-collapse text-left text-[12px]">
        <thead className="border-b border-[#d5dbdb] bg-[#fafafa] text-[11px] font-bold uppercase text-[#545b64]">
          <tr>
            <th className="px-3 py-2">Provider ID</th><th className="px-3 py-2">Model</th>
            <th className="px-3 py-2">Circuit State</th><th className="px-3 py-2">Failures / Trips</th>
            <th className="px-3 py-2">Latency Overhead</th><th className="px-3 py-2">Chaos Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eaeded] font-mono text-[12px]">
          {providers.map((snap) => (
            <ProviderRow key={snap.provider} snapshot={snap} isUpdating={isUpdating} onSetChaos={(m) => onSetChaos(snap.provider, m)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
