import type { ProviderName } from '@fluxgate/shared';
import { ProviderError, toProviderError } from './provider-error.js';

export function parseJsonLine(raw: string): unknown | null {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export async function* readTextLines(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let start = 0;
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(start, nl).replace(/\r$/, '');
        if (line.length > 0) yield line;
        start = nl + 1;
        nl = buffer.indexOf('\n', start);
      }
      if (start > 0) buffer = buffer.slice(start);
    }
    const tail = (buffer + decoder.decode()).replace(/\r$/, '');
    if (tail.trim().length > 0) yield tail;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function postProviderJson(params: {
  provider: ProviderName;
  url: string;
  body: string;
  signal: AbortSignal;
  timeoutMs?: number | undefined;
  headers?: Record<string, string>;
}): Promise<globalThis.Response> {
  const signal =
    params.timeoutMs !== undefined && params.timeoutMs > 0
      ? AbortSignal.any([params.signal, AbortSignal.timeout(params.timeoutMs)])
      : params.signal;
  try {
    const response = await fetch(params.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...params.headers },
      body: params.body,
      signal,
    });
    if (response.ok) return response;
    const text = await response.text().catch(() => '');
    throw new ProviderError(params.provider, response.status, `${params.provider} HTTP ${response.status}: ${text.slice(0, 200) || response.statusText}`);
  } catch (error: unknown) {
    if (params.signal.aborted) {
      throw new ProviderError(params.provider, 499, 'Upstream request aborted by client', 'client_aborted');
    }
    throw toProviderError(params.provider, error);
  }
}

export async function* streamProviderLines<TChunk>(params: {
  provider: ProviderName;
  response: globalThis.Response;
  signal: AbortSignal;
  parseLine: (line: string) => TChunk | 'done' | null;
}): AsyncGenerator<TChunk> {
  if (params.response.body === null) {
    throw toProviderError(params.provider, new Error(`${params.provider} returned an empty response body`));
  }
  try {
    for await (const line of readTextLines(params.response.body, params.signal)) {
      const parsed = params.parseLine(line);
      if (parsed === 'done') break;
      if (parsed !== null) yield parsed;
    }
  } catch (error: unknown) {
    throw toProviderError(params.provider, error);
  }
}

export function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal.aborted) {
    const err = new Error('Operation aborted');
    err.name = 'AbortError';
    return Promise.reject(err);
  }
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = (): void => {
      clearTimeout(timer);
      const err = new Error('Operation aborted');
      err.name = 'AbortError';
      reject(err);
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
