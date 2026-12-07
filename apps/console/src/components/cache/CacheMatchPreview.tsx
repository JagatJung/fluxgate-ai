import type { CacheInspectResponse } from '@fluxgate/shared';

export function CacheMatchPreview({ result }: { result: CacheInspectResponse }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-md border border-zinc-800 bg-zinc-950/70 p-3">
        <p className="mb-1 font-mono text-[11px] text-zinc-400">INCOMING QUERY PROMPT</p>
        <p className="font-mono text-xs text-zinc-100">{result.incomingPrompt}</p>
      </div>
      <div className="rounded-md border border-zinc-800 bg-zinc-950/70 p-3">
        <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
          <span className="text-zinc-400">NEAREST CACHED VECTOR ({result.embedderModel})</span>
          <span className={result.hit ? 'text-emerald-400' : 'text-amber-400'}>
            {result.hit ? 'HIT' : 'MISS'} · sim {result.similarity?.toFixed(4) ?? 'n/a'} · {result.latencyMs}ms
          </span>
        </div>
        <p className="font-mono text-xs text-zinc-200">{result.matchedPrompt ?? 'No vector match found.'}</p>
        {result.cachedResponse && (
          <p className="mt-2 border-t border-zinc-800 pt-2 font-mono text-xs text-zinc-400">{result.cachedResponse}</p>
        )}
      </div>
    </div>
  );
}
