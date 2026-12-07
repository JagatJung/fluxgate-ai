import { useEffect, useRef, useState } from 'react';
import { sendDemoChatCompletion } from '../api/gateway-controls.api.js';

const DEMO_PROMPTS = [
  'Explain how GCRA rate limiting works in Redis',
  'Explain how GCRA rate limiting works with Redis',
  'What is pgvector HNSW indexing used for?',
  'How does pgvector HNSW indexing speed up cosine search?',
  'Describe pre-TTFT circuit breaker failover in SSE proxies.',
];

export interface UseDemoModeResult {
  enabled: boolean;
  toggle: () => void;
  tickCount: number;
  lastError: string | null;
}

async function runDemoTick(index: number): Promise<void> {
  const prompt = DEMO_PROMPTS[index % DEMO_PROMPTS.length] ?? 'Hello FluxGate';
  await sendDemoChatCompletion(
    { model: 'gpt-4o-mini', stream: false, messages: [{ role: 'user', content: prompt }] },
    { cacheThreshold: 0.88 },
  );
}

export function useDemoMode(): UseDemoModeResult {
  const [enabled, setEnabled] = useState(false);
  const [tickCount, setTickCount] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const indexRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const execute = (): void => {
      const nextIdx = indexRef.current;
      indexRef.current += 1;
      void runDemoTick(nextIdx)
        .then(() => { if (!cancelled) { setTickCount((c) => c + 1); setLastError(null); } })
        .catch((err: unknown) => {
          if (!cancelled) setLastError(err instanceof Error ? err.message : 'Demo traffic failed');
        });
    };
    execute();
    const timer = setInterval(execute, 2200);
    return () => { cancelled = true; clearInterval(timer); };
  }, [enabled]);

  return { enabled, toggle: () => setEnabled((v) => !v), tickCount, lastError };
}
