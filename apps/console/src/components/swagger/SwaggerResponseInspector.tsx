import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { SwaggerExecuteResult } from '../../api/swagger-execute.api.js';
import { HttpStatusBadge } from '../common/StatusBadge.js';

const DISPLAY_HEADERS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'x-ratelimit-limit', label: 'X-RateLimit-Limit' },
  { key: 'x-ratelimit-remaining', label: 'X-RateLimit-Remaining' },
  { key: 'x-ratelimit-reset', label: 'X-RateLimit-Reset' },
  { key: 'retry-after', label: 'Retry-After' },
  { key: 'x-cache-status', label: 'X-Cache-Status' },
  { key: 'x-cache-similarity', label: 'X-Cache-Similarity' },
  { key: 'x-fluxgate-provider', label: 'X-FluxGate-Provider' },
  { key: 'x-fluxgate-failover', label: 'X-FluxGate-Failover' },
];

function CurlBlock({ curlCommand }: { curlCommand: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = (): void => {
    void navigator.clipboard?.writeText(curlCommand).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase text-[#545b64]">cURL</span>
        <button type="button" onClick={handleCopy} className="aws-btn-secondary !h-[24px] !px-2 !text-[11px]">
          {copied ? <Check className="h-3 w-3 text-[#037f0c]" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto rounded-[2px] border border-[#232f3e] bg-[#0f1b2a] p-3 font-mono text-[11px] text-[#f2f3f3]">{curlCommand}</pre>
    </div>
  );
}

function ResponseHeadersTable({ headers }: { headers: Record<string, string> }) {
  return (
    <div className="overflow-x-auto rounded-[2px] border border-[#d5dbdb] bg-white">
      <table className="w-full border-collapse text-left font-mono text-[12px]">
        <thead className="border-b border-[#eaeded] bg-[#fafafa] font-sans text-[11px] font-bold uppercase text-[#545b64]">
          <tr><th className="px-3 py-1.5">Response Header</th><th className="px-3 py-1.5">Value</th></tr>
        </thead>
        <tbody className="divide-y divide-[#eaeded]">
          {DISPLAY_HEADERS.map((h) => (
            <tr key={h.key}><td className="px-3 py-1.5 font-semibold text-[#16191f]">{h.label}</td><td className="px-3 py-1.5 text-[#545b64]">{headers[h.key] ?? '—'}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResponseDetails({ result }: { result: SwaggerExecuteResult }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="text-[11px] font-bold uppercase text-[#545b64]">Server Response</span>
        <HttpStatusBadge statusCode={result.status} />
        <span className="font-mono text-[11px] text-[#545b64]">{result.durationMs} ms</span>
      </div>
      <ResponseHeadersTable headers={result.headers} />
      <div>
        <p className="mb-1 text-[11px] font-bold uppercase text-[#545b64]">Response Body / SSE Stream</p>
        <pre className="max-h-64 overflow-auto rounded-[2px] border border-[#d5dbdb] bg-[#fafafa] p-3 font-mono text-[11px] text-[#16191f]">{result.bodyText}</pre>
      </div>
    </div>
  );
}

export function SwaggerResponseInspector({ curlCommand, result, error }: { curlCommand: string; result: SwaggerExecuteResult | null; error: string | null }) {
  return (
    <div className="space-y-3 border-t border-[#eaeded] pt-3">
      <CurlBlock curlCommand={curlCommand} />
      {error && <div className="rounded-[2px] border border-[#d13212] bg-[#fdf3f1] px-3 py-2 font-mono text-[12px] text-[#d13212]">{error}</div>}
      {result && <ResponseDetails result={result} />}
    </div>
  );
}
