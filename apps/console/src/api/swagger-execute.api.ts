import { buildGatewayUrl } from './api-client.js';

export interface SwaggerExecuteInput {
  path: string;
  method: 'POST' | 'GET';
  headers: Record<string, string>;
  bodyText: string;
  onChunk?: (accumulatedText: string) => void;
}

export interface SwaggerExecuteResult {
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  bodyText: string;
}

const INSPECTED_HEADER_KEYS = [
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'retry-after',
  'x-cache-status',
  'x-cache-similarity',
  'x-fluxgate-provider',
  'x-fluxgate-failover',
  'content-type',
] as const;

function extractHeaders(raw: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of INSPECTED_HEADER_KEYS) {
    const val = raw.get(key);
    if (val !== null) out[key] = val;
  }
  return out;
}

function tryFormatJson(rawText: string): string {
  try {
    return JSON.stringify(JSON.parse(rawText) as unknown, null, 2);
  } catch {
    return rawText;
  }
}

async function readStreamBody(
  response: Response,
  onChunk?: (accumulatedText: string) => void,
): Promise<string> {
  if (!response.body) return await response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let accumulated = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    accumulated += decoder.decode(value, { stream: true });
    onChunk?.(accumulated);
  }
  return accumulated;
}

export async function executeSwaggerRequest(
  input: SwaggerExecuteInput,
): Promise<SwaggerExecuteResult> {
  const startedAt = performance.now();
  const response = await fetch(buildGatewayUrl(input.path), {
    method: input.method,
    headers: { 'content-type': 'application/json', ...input.headers },
    ...(input.method === 'POST' ? { body: input.bodyText } : {}),
  });

  const headers = extractHeaders(response.headers);
  const contentType = headers['content-type'] ?? '';
  const bodyText = contentType.includes('text/event-stream')
    ? await readStreamBody(response, input.onChunk)
    : tryFormatJson(await response.text());

  return {
    status: response.status,
    durationMs: Math.round(performance.now() - startedAt),
    headers,
    bodyText,
  };
}
