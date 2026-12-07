import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import { applyRateLimitHeaders } from './rate-limit-headers.helper.js';
import { getRequestState } from './request-context.store.js';

@Injectable()
export class RateLimitHeaderInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const decision = getRequestState(req)?.rateLimitDecision;
    if (decision !== undefined && !res.headersSent) {
      applyRateLimitHeaders(res, decision);
    }
    return next.handle();
  }
}
