import { HttpStatus } from '@nestjs/common';

export interface SseHeaderTarget {
  status(code: number): unknown;
  setHeader(name: string, value: string): unknown;
  flushHeaders(): void;
}

export interface SseWritableResponse extends SseHeaderTarget {
  headersSent: boolean;
  writableEnded: boolean;
  write(chunk: string): boolean;
  end(): unknown;
  json(body: unknown): unknown;
}

export function initSseResponse(
  response: SseHeaderTarget,
  extraHeaders?: Record<string, string>,
): void {
  response.status(HttpStatus.OK);
  response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  response.setHeader('Cache-Control', 'no-cache, no-transform');
  response.setHeader('Connection', 'keep-alive');
  response.setHeader('X-Accel-Buffering', 'no');
  if (extraHeaders !== undefined) {
    for (const [headerName, headerValue] of Object.entries(extraHeaders)) {
      response.setHeader(headerName, headerValue);
    }
  }
  response.flushHeaders();
}
