import type { CacheInspectResponse } from '@fluxgate/shared';

function MatchBadge({ result }: { result: CacheInspectResponse }) {
  const cls = result.hit
    ? 'border-[#037f0c] bg-[#f2f8f0] text-[#037f0c]'
    : 'border-[#8d6605] bg-[#fffce8] text-[#8d6605]';
  return (
    <span className={`rounded-[2px] border px-1.5 py-0.5 font-mono font-semibold ${cls}`}>
      {result.hit ? 'HIT' : 'MISS'} · sim {result.similarity?.toFixed(4) ?? 'n/a'} · {result.latencyMs} ms
    </span>
  );
}

export function CacheMatchPreview({ result }: { result: CacheInspectResponse }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-[2px] border border-[#d5dbdb] bg-[#fafafa] p-3">
        <p className="mb-1 text-[11px] font-bold uppercase text-[#545b64]">Incoming Query Prompt</p>
        <p className="font-mono text-[12px] text-[#16191f]">{result.incomingPrompt}</p>
      </div>
      <div className="rounded-[2px] border border-[#d5dbdb] bg-[#fafafa] p-3">
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold uppercase text-[#545b64]">Nearest Cached Vector ({result.embedderModel})</span>
          <MatchBadge result={result} />
        </div>
        <p className="font-mono text-[12px] text-[#16191f]">{result.matchedPrompt ?? 'No vector match found.'}</p>
        {result.cachedResponse && <p className="mt-2 border-t border-[#eaeded] pt-2 font-mono text-[11px] text-[#545b64]">{result.cachedResponse}</p>}
      </div>
    </div>
  );
}
