import type { CacheStatus, CircuitState } from '@fluxgate/shared';

const CIRCUIT_STYLE: Record<CircuitState, string> = {
  CLOSED: 'border-[#037f0c] bg-[#f2f8f0] text-[#037f0c]',
  'HALF-OPEN': 'border-[#8d6605] bg-[#fffce8] text-[#8d6605]',
  OPEN: 'border-[#d13212] bg-[#fdf3f1] text-[#d13212]',
};

const CACHE_STYLE: Record<CacheStatus, string> = {
  HIT: 'border-[#037f0c] bg-[#f2f8f0] text-[#037f0c]',
  MISS: 'border-[#8d6605] bg-[#fffce8] text-[#8d6605]',
  BYPASS: 'border-[#d5dbdb] bg-[#fafafa] text-[#545b64]',
};

export type SwaggerBadgeMethod = 'POST' | 'GET' | 'ADMIN';

const METHOD_STYLE: Record<SwaggerBadgeMethod, string> = {
  POST: 'bg-[#49cc90] text-white',
  GET: 'bg-[#61affe] text-white',
  ADMIN: 'bg-[#fca130] text-white',
};

export function HttpStatusBadge({ statusCode }: { statusCode: number }) {
  const style =
    statusCode >= 500 || statusCode === 429
      ? 'border-[#d13212] bg-[#fdf3f1] text-[#d13212]'
      : statusCode >= 400
        ? 'border-[#8d6605] bg-[#fffce8] text-[#8d6605]'
        : 'border-[#037f0c] bg-[#f2f8f0] text-[#037f0c]';
  return (
    <span className={`inline-block rounded-[2px] border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${style}`}>
      {statusCode}
    </span>
  );
}

export function CircuitStateBadge({ state }: { state: CircuitState }) {
  return (
    <span className={`inline-block rounded-[2px] border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${CIRCUIT_STYLE[state]}`}>
      {state}
    </span>
  );
}

export function CacheStatusBadge({ status }: { status: CacheStatus }) {
  return (
    <span className={`inline-block rounded-[2px] border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${CACHE_STYLE[status]}`}>
      {status}
    </span>
  );
}

export function MethodBadge({ method }: { method: SwaggerBadgeMethod }) {
  return (
    <span className={`inline-flex min-w-[54px] items-center justify-center rounded-[2px] px-2 py-1 font-mono text-[11px] font-bold uppercase leading-none ${METHOD_STYLE[method]}`}>
      {method}
    </span>
  );
}
