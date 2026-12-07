import { randomUUID } from 'node:crypto';
import type { RequestGatewayState } from './ratelimit.interface.js';

const requestStateMap = new WeakMap<object, RequestGatewayState>();

export function getOrCreateRequestState(req: object): RequestGatewayState {
  const existing = requestStateMap.get(req);
  if (existing !== undefined) {
    return existing;
  }
  const initial: RequestGatewayState = { requestId: `req_${randomUUID()}` };
  requestStateMap.set(req, initial);
  return initial;
}

export function getRequestState(req: object): RequestGatewayState | undefined {
  return requestStateMap.get(req);
}
