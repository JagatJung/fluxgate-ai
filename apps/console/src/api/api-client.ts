import type { z } from 'zod';

const BASE_URL = (import.meta.env.VITE_GATEWAY_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export interface FetchValidatedOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
}

export function buildGatewayUrl(path: string): string {
  return `${BASE_URL}${path}`;
}

export async function fetchValidated<T>(
  path: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  options: FetchValidatedOptions = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { accept: 'application/json', ...options.headers };
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  const response = await fetch(buildGatewayUrl(path), {
    method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  if (!response.ok) {
    const snippet = (await response.text().catch(() => '')).slice(0, 120);
    throw new Error(`Gateway ${method} ${path} failed (${response.status}): ${snippet}`);
  }
  return schema.parse((await response.json()) as unknown);
}
