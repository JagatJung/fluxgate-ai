import type { ProviderName } from '@fluxgate/shared';

export class ProviderError extends Error {
  readonly provider: ProviderName;
  readonly statusCode: number;
  readonly retryable: boolean;
  readonly code: string;

  constructor(
    provider: ProviderName,
    statusCode: number,
    message: string,
    code = 'upstream_error',
  ) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.statusCode = statusCode;
    this.retryable = statusCode === 429 || statusCode >= 500 || statusCode === 408;
    this.code = code;
  }
}

export function toProviderError(provider: ProviderName, error: unknown): ProviderError {
  if (error instanceof ProviderError) {
    return error;
  }
  if (error instanceof Error && error.name === 'TimeoutError') {
    return new ProviderError(provider, 504, `${provider} upstream request timed out`, 'upstream_timeout');
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return new ProviderError(provider, 499, 'Upstream request aborted by client', 'client_aborted');
  }
  const msg = error instanceof Error ? error.message : String(error);
  return new ProviderError(provider, 503, msg, 'upstream_unreachable');
}
