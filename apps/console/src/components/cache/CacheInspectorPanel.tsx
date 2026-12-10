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
    <div className="flex flex-col gap-3 rounded-[2px] border border-[#d5dbdb] bg-[#fafafa] p-3 md:flex-row md:items-center">
      <input value={props.prompt} onChange={(e) => props.onPrompt(e.target.value)} placeholder="Enter paraphrased prompt..." className="h-[30px] flex-1 rounded-[2px] border border-[#d5dbdb] bg-white px-2.5 font-mono text-[12px] text-[#16191f]" />
      <label className="flex items-center gap-2 font-mono text-[12px] text-[#545b64]">
        theta: <strong className="text-[#16191f]">{props.threshold.toFixed(2)}</strong>
        <input type="range" min={0.8} max={0.99} step={0.01} value={props.threshold} onChange={(e) => props.onThreshold(Number(e.target.value))} className="accent-[#0073bb]" />
      </label>
      <button type="button" disabled={props.isPending} onClick={props.onTest} className="aws-btn-primary">
        <Search className="h-3.5 w-3.5" /><span>{props.isPending ? 'Querying...' : 'Test Cache'}</span>
      </button>
    </div>
  );
}

export function CacheInspectorPanel() {
  const [prompt, setPrompt] = useState('Explain how GCRA rate limiting works with Redis');
  const [threshold, setThreshold] = useState(0.88);
  const summaryQuery = useQuery({ queryKey: ['telemetry-summary'], queryFn: () => fetchTelemetrySummary(50), refetchInterval: 10_000 });
  const inspectMutation = useMutation({
    mutationFn: async () => {
      const inspected = await inspectSemanticCache({ prompt, threshold });
      await sendDemoChatCompletion({ model: 'gpt-4o-mini', stream: false, messages: [{ role: 'user', content: prompt }] }, { cacheThreshold: threshold }).catch(() => undefined);
      return inspected;
    },
  });

  return (
    <PanelSection title="Semantic Cache Inspector (pgvector HNSW)" subtitle="Tune cosine similarity threshold theta (0.80 - 0.99) sent via x-cache-threshold">
      <CacheKpiStrip summary={summaryQuery.data} />
      <CacheQueryBar prompt={prompt} threshold={threshold} isPending={inspectMutation.isPending} onPrompt={setPrompt} onThreshold={setThreshold} onTest={() => inspectMutation.mutate()} />
      {inspectMutation.error && <p className="rounded-[2px] border border-[#d13212] bg-[#fdf3f1] px-3 py-2 font-mono text-[12px] text-[#d13212]">{inspectMutation.error.message}</p>}
      {inspectMutation.data && <CacheMatchPreview result={inspectMutation.data} />}
    </PanelSection>
  );
}
