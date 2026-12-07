import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

export function parseOrBadRequest<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  rawPayload: unknown,
  label: string,
  code = 'invalid_payload',
): T {
  const parsed = schema.safeParse(rawPayload);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new BadRequestException({
      error: {
        message: `Invalid ${label}: ${detail}`,
        type: 'invalid_request_error',
        param: null,
        code,
      },
    });
  }
  return parsed.data;
}
