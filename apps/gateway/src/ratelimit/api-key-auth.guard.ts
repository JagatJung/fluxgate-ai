import { createHash } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedApiKey } from './ratelimit.interface.js';
import { getOrCreateRequestState } from './request-context.store.js';

export const API_KEY_LOOKUP_TOKEN = Symbol('API_KEY_LOOKUP_TOKEN');

export interface ApiKeyLookup {
  findActiveByHash(keyHash: string): Promise<AuthenticatedApiKey | null>;
}

@Injectable()
export class PrismaApiKeyLookup implements ApiKeyLookup {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findActiveByHash(keyHash: string): Promise<AuthenticatedApiKey | null> {
    const record = await this.prisma.apiKey.findUnique({ where: { keyHash } });
    if (record === null || !record.isActive) {
      return null;
    }
    return {
      id: record.id,
      name: record.name,
      policy: {
        rpsLimit: record.rpsLimit,
        rpsBurst: record.rpsBurst,
        tpmLimit: record.tpmLimit,
        tpmBurst: record.tpmBurst,
      },
    };
  }
}

function extractBearerToken(headerValue: string | string[] | undefined): string | null {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (raw === undefined || !raw.startsWith('Bearer ')) {
    return null;
  }
  const token = raw.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function invalidApiKeyError(message: string): UnauthorizedException {
  return new UnauthorizedException({
    error: {
      message,
      type: 'invalid_request_error',
      param: null,
      code: 'invalid_api_key',
    },
  });
}

@Injectable()
export class ApiKeyAuthGuard implements CanActivate {
  constructor(@Inject(API_KEY_LOOKUP_TOKEN) private readonly lookup: ApiKeyLookup) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const token = extractBearerToken(req.headers.authorization);
    if (token === null) {
      throw invalidApiKeyError('Missing or malformed Authorization Bearer token.');
    }
    const keyHash = createHash('sha256').update(token).digest('hex');
    const apiKey = await this.lookup.findActiveByHash(keyHash);
    if (apiKey === null) {
      throw invalidApiKeyError('Invalid or inactive FluxGate API key.');
    }
    getOrCreateRequestState(req).apiKey = apiKey;
    return true;
  }
}
