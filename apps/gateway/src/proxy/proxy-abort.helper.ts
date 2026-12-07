export interface AbortableRequest {
  complete?: boolean | undefined;
  on(event: 'close', listener: () => void): unknown;
  off(event: 'close', listener: () => void): unknown;
}

export interface AbortableResponse {
  writableEnded: boolean;
  on(event: 'close', listener: () => void): unknown;
  off(event: 'close', listener: () => void): unknown;
}

export interface BoundAbortHandle {
  controller: AbortController;
  cleanup: () => void;
}

export function bindAbortOnDisconnect(
  req: AbortableRequest,
  res: AbortableResponse,
): BoundAbortHandle {
  const controller = new AbortController();

  const onReqClose = (): void => {
    if (req.complete !== true && !controller.signal.aborted) {
      controller.abort();
    }
  };
  const onResClose = (): void => {
    if (!res.writableEnded && !controller.signal.aborted) {
      controller.abort();
    }
  };

  req.on('close', onReqClose);
  res.on('close', onResClose);

  return {
    controller,
    cleanup: () => {
      req.off('close', onReqClose);
      res.off('close', onResClose);
    },
  };
}
