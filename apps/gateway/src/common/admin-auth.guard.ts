import { timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '../config/config.service.js';

function readHeader(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

function extractAdminToken(req: Request): string | null {
  const headerKey = readHeader(req.headers['x-admin-key']);
  if (headerKey !== undefined && headerKey.trim().length > 0) {
    return headerKey.trim();
  }
  const auth = readHeader(req.headers.authorization);
  if (auth !== undefined && auth.startsWith('Bearer ')) {
    const bearer = auth.slice('Bearer '.length).trim();
    return bearer.length > 0 ? bearer : null;
  }
  return null;
}

function safeCompare(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.config.gatewayMode === 'demo' && this.config.all.NODE_ENV !== 'production') {
      return true;
    }
    const req = context.switchToHttp().getRequest<Request>();
    const token = extractAdminToken(req);
    if (token === null || !safeCompare(token, this.config.all.ADMIN_API_KEY)) {
      throw new UnauthorizedException({
        error: {
          message: 'Valid ADMIN_API_KEY is required for /admin endpoints.',
          type: 'invalid_request_error',
          param: null,
          code: 'invalid_admin_key',
        },
      });
    }
    return true;
  }
}
