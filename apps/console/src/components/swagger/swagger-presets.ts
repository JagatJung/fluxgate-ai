import type { SwaggerBadgeMethod } from '../common/StatusBadge.js';

export interface SwaggerPreset {
  label: string;
  stream: boolean;
  cacheBypass: boolean;
  body: string;
}

export interface SwaggerEndpointSpec {
  id: string;
  badgeMethod: SwaggerBadgeMethod;
  httpMethod: 'POST' | 'GET';
  path: string;
  summary: string;
  supportsChatHeaders: boolean;
  defaultBody: string;
  presets: readonly SwaggerPreset[];
}

export const SWAGGER_ENDPOINTS: readonly SwaggerEndpointSpec[] = [
  {
    id: 'chat-completions',
    badgeMethod: 'POST',
    httpMethod: 'POST',
    path: '/v1/chat/completions',
    summary: 'OpenAI-compatible chat completion with GCRA rate limiting, pgvector cache, and SSE failover',
    supportsChatHeaders: true,
    defaultBody: JSON.stringify(
      {
        model: 'gpt-4o-mini',
        stream: false,
        temperature: 0.2,
        messages: [{ role: 'user', content: 'Explain how GCRA rate limiting works in Redis' }],
      },
      null,
      2,
    ),
    presets: [
      {
        label: 'Paraphrased Cache Test',
        stream: false,
        cacheBypass: false,
        body: JSON.stringify(
          {
            model: 'gpt-4o-mini',
            stream: false,
            temperature: 0.2,
            messages: [{ role: 'user', content: 'Explain how GCRA rate limiting works with Redis' }],
          },
          null,
          2,
        ),
      },
      {
        label: 'Multi-Turn Bypass Test',
        stream: false,
        cacheBypass: false,
        body: JSON.stringify(
          {
            model: 'gpt-4o-mini',
            stream: false,
            temperature: 0.2,
            messages: [
              { role: 'user', content: 'What is pgvector HNSW?' },
              { role: 'assistant', content: 'HNSW is an approximate nearest-neighbor graph index.' },
              { role: 'user', content: 'How does ef_search affect recall?' },
            ],
          },
          null,
          2,
        ),
      },
      {
        label: 'High-Temp Bypass Test',
        stream: false,
        cacheBypass: false,
        body: JSON.stringify(
          {
            model: 'gpt-4o-mini',
            stream: false,
            temperature: 0.9,
            messages: [{ role: 'user', content: 'Write a haiku about circuit breakers' }],
          },
          null,
          2,
        ),
      },
    ],
  },
  {
    id: 'semantic-search',
    badgeMethod: 'POST',
    httpMethod: 'POST',
    path: '/v1/semantic-search',
    summary: 'Direct pgvector HNSW cosine similarity search over ingested knowledge chunks',
    supportsChatHeaders: false,
    defaultBody: JSON.stringify(
      { query: 'How does GCRA rate limiting work?', topK: 3, minSimilarity: 0.85 },
      null,
      2,
    ),
    presets: [],
  },
  {
    id: 'admin-chaos',
    badgeMethod: 'ADMIN',
    httpMethod: 'POST',
    path: '/admin/chaos',
    summary: 'Inject or clear upstream fault simulation (http_500, http_429, latency_3000ms, none)',
    supportsChatHeaders: false,
    defaultBody: JSON.stringify({ provider: 'chaos-mock', mode: 'http_500' }, null, 2),
    presets: [],
  },
];

export function buildCurlCommand(
  path: string,
  headers: Record<string, string>,
  bodyText: string,
): string {
  const headerFlags = Object.entries(headers)
    .map(([k, v]) => `  -H "${k}: ${v}" \\`)
    .join('\n');
  const escapedBody = bodyText.replace(/'/g, "'\\''");
  return `curl -i -X POST "http://localhost:3000${path}" \\\n  -H "Content-Type: application/json" \\\n${headerFlags}\n  -d '${escapedBody}'`;
}
