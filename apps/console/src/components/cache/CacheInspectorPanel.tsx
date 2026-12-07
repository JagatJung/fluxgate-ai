import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { inspectSemanticCache, sendDemoChatCompletion } from '../../api/gateway-controls.api.js';
import { fetchTelemetrySummary } from '../../api/telemetry.api.js';
import { PanelSection } from '../common/PanelSection.js';
import { CacheKpiStrip } from './CacheKpiStrip.js';
import { CacheMatchPreview } from './CacheMatchPreview.js';

function CacheQueryBar(props: {
  prompt: string; threshold: number; isPending: boolean;
  onPrompt: (val: string) => void; onThreshold: (val: number) => void; onTest: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-zinc-800 bg-zinc-950/60 p-3 md:flex-row md:items-center">
      <input value={props.prompt} onChange={(e) => props.onPrompt(e.target.value)} placeholder="Enter paraphrased prompt..." className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-100" />
      <label className="flex items-center gap-2 font-mono text-xs text-zinc-300">
        theta: {props.threshold.toFixed(2)}
        <input type="range" min={0.8} max={0.99} step={0.01} value={props.threshold} onChange={(e) => props.onThreshold(Number(e.target.value))} className="accent-emerald-400" />
      </label>
      <button type="button" disabled={props.isPending} onClick={props.onTest} className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-medium text-emerald-300 hover:bg-emerald-500/25">
        <Search className="h-3.5 w-3.5" /> {props.isPending ? 'Querying...' : 'Test Cache'}
      </button>
    </div>
  );
}

export function CacheInspectorPanel() {
  const [prompt, setPrompt] = useState('Explain how GCRA rate limiting works with Redis');
  const [threshold, setThreshold] = useState(0.88);
  const summaryQuery = useQuery({ queryKey: ['telemetry-summary'], queryFn: () => fetchTelemetrySummary(50), refetchInterval: 4000 });
  const inspectMutation = useMutation({
    mutationFn: async () => {
      const inspected = await inspectSemanticCache({ prompt, threshold });
      await sendDemoChatCompletion({ model: 'gpt-4o-mini', stream: false, messages: [{ role: 'user', content: prompt }] }, { cacheThreshold: threshold }).catch(() => undefined);
      return inspected;
    },
  });

  return (
    <PanelSection title="Semantic Cache Inspector (pgvector HNSW)" subtitle="Tune cosine threshold theta (0.80 - 0.99) sent via x-cache-threshold">
      <CacheKpiStrip summary={summaryQuery.data} />
      <CacheQueryBar prompt={prompt} threshold={threshold} isPending={inspectMutation.isPending} onPrompt={setPrompt} onThreshold={setThreshold} onTest={() => inspectMutation.mutate()} />
      {inspectMutation.error && <p className="font-mono text-xs text-rose-400">{inspectMutation.error.message}</p>}
      {inspectMutation.data && <CacheMatchPreview result={inspectMutation.data} />}
    </PanelSection>
  );
}
