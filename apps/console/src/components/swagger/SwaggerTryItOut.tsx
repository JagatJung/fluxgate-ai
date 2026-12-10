import { useState } from 'react';
import { executeSwaggerRequest, type SwaggerExecuteResult } from '../../api/swagger-execute.api.js';
import { buildCurlCommand, type SwaggerEndpointSpec, type SwaggerPreset } from './swagger-presets.js';
import { SwaggerParametersTable } from './SwaggerParametersTable.js';
import { SwaggerResponseInspector } from './SwaggerResponseInspector.js';

function syncStreamInBody(bodyText: string, stream: boolean): string {
  try {
    const parsed = JSON.parse(bodyText) as Record<string, unknown>;
    if (typeof parsed === 'object' && parsed !== null) return JSON.stringify({ ...parsed, stream }, null, 2);
  } catch {
    // Keep raw text when user is mid-edit
  }
  return bodyText;
}

function buildHeaders(auth: string, supportsChat: boolean, bypass: boolean, threshold: number): Record<string, string> {
  const headers: Record<string, string> = {};
  if (auth.trim()) headers.authorization = auth.trim();
  if (supportsChat) {
    headers['x-cache-bypass'] = String(bypass);
    headers['x-cache-threshold'] = threshold.toFixed(2);
  }
  return headers;
}

function BodyEditor({ bodyText, presets, onChangeBody, onSelectPreset }: {
  bodyText: string; presets: readonly SwaggerPreset[];
  onChangeBody: (val: string) => void; onSelectPreset: (p: SwaggerPreset) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase text-[#545b64]">Request Body (application/json)</span>
        {presets.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button key={p.label} type="button" onClick={() => onSelectPreset(p)} className="aws-btn-secondary !h-[24px] !px-2 !text-[11px]">{p.label}</button>
            ))}
          </div>
        )}
      </div>
      <textarea rows={7} value={bodyText} onChange={(e) => onChangeBody(e.target.value)} className="w-full rounded-[2px] border border-[#d5dbdb] bg-[#fafafa] p-2.5 font-mono text-[12px] text-[#16191f]" />
    </div>
  );
}

function useSwaggerRunner(path: string, method: 'POST' | 'GET') {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SwaggerExecuteResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (headers: Record<string, string>, bodyText: string): Promise<void> => {
    if (method === 'POST') {
      try { JSON.parse(bodyText); } catch { setError('Invalid JSON in request body.'); return; }
    }
    setBusy(true);
    setError(null);
    try {
      const res = await executeSwaggerRequest({
        path, method, headers, bodyText,
        onChunk: (txt) => setResult({ status: 200, durationMs: 0, headers: {}, bodyText: txt }),
      });
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };
  return { busy, result, error, run };
}

export function SwaggerTryItOut({ endpoint }: { endpoint: SwaggerEndpointSpec }) {
  const [auth, setAuth] = useState('Bearer fg_demo_local_key_12345');
  const [bypass, setBypass] = useState(false);
  const [threshold, setThreshold] = useState(0.88);
  const [stream, setStream] = useState(false);
  const [bodyText, setBodyText] = useState(endpoint.defaultBody);
  const runner = useSwaggerRunner(endpoint.path, endpoint.httpMethod);
  const headers = buildHeaders(auth, endpoint.supportsChatHeaders, bypass, threshold);

  return (
    <div className="space-y-3 border-t border-[#d5dbdb] bg-white p-4">
      <SwaggerParametersTable
        authorization={auth} cacheBypass={bypass} cacheThreshold={threshold} stream={stream}
        supportsChatHeaders={endpoint.supportsChatHeaders} onChangeAuth={setAuth} onChangeBypass={setBypass}
        onChangeThreshold={setThreshold} onChangeStream={(v) => { setStream(v); setBodyText((p) => syncStreamInBody(p, v)); }}
      />
      <BodyEditor bodyText={bodyText} presets={endpoint.presets} onChangeBody={setBodyText} onSelectPreset={(p) => { setStream(p.stream); setBypass(p.cacheBypass); setBodyText(p.body); }} />
      <button type="button" disabled={runner.busy} onClick={() => void runner.run(headers, bodyText)} className="flex h-[32px] w-full items-center justify-center rounded-[2px] bg-[#0073bb] text-[13px] font-bold text-white hover:bg-[#005a94] disabled:opacity-50">
        {runner.busy ? 'Executing...' : 'Execute'}
      </button>
      <SwaggerResponseInspector curlCommand={buildCurlCommand(endpoint.path, headers, bodyText)} result={runner.result} error={runner.error} />
    </div>
  );
}
