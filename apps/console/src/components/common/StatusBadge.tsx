import type { CacheStatus, CircuitState } from '@fluxgate/shared';

const CIRCUIT_STYLE: Record<CircuitState, string> = {
  CLOSED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  'HALF-OPEN': 'border-amber-500/40 bg-amber-500/15 text-amber-400',
  OPEN: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
};

const CACHE_STYLE: Record<CacheStatus, string> = {
  HIT: 'text-emerald-400',
  MISS: 'text-amber-400',
  BYPASS: 'text-zinc-400',
};

export function HttpStatusBadge({ statusCode }: { statusCode: number }) {
  const style =
    statusCode >= 500 || statusCode === 429
      ? 'border-rose-500/30 bg-rose-500/15 text-rose-400'
      : statusCode >= 400
        ? 'border-amber-500/30 bg-amber-500/15 text-amber-400'
        : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400';
  return <span className={`rounded border px-1.5 py-0.5 font-mono text-xs ${style}`}>{statusCode}</span>;
}

export function CircuitStateBadge({ state }: { state: CircuitState }) {
  return <span className={`rounded border px-2 py-0.5 font-mono text-xs ${CIRCUIT_STYLE[state]}`}>{state}</span>;
}

export function CacheStatusLabel({ status, similarity }: { status: CacheStatus; similarity: number | null }) {
  return (
    <span className={`font-mono text-xs ${CACHE_STYLE[status]}`}>
      {status}
      {similarity !== null ? ` (${similarity.toFixed(2)})` : ''}
    </span>
  );
}
