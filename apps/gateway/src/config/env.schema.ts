import { z } from 'zod';

const EnvRawSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  GATEWAY_MODE: z.enum(['local', 'demo']).default('local'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://fluxgate:fluxgate@localhost:5432/fluxgate?schema=public'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  OLLAMA_BASE_URL: z.string().url().default('http://localhost:11434'),
  OLLAMA_CHAT_MODEL: z.string().min(1).default('llama3.2'),
  OLLAMA_EMBED_MODEL: z.string().min(1).default('nomic-embed-text'),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_DEFAULT_MODEL: z.string().min(1).default('gpt-4o-mini'),
  EMBEDDER_MODE: z.enum(['ollama', 'hash']).default('ollama'),
  DEFAULT_RATE_LIMIT_RPS: z.coerce.number().positive().default(10),
  DEFAULT_RATE_LIMIT_BURST_RPS: z.coerce.number().int().positive().default(20),
  DEFAULT_RATE_LIMIT_TPM: z.coerce.number().positive().default(60000),
  DEFAULT_RATE_LIMIT_BURST_TPM: z.coerce.number().int().positive().default(120000),
  CIRCUIT_FAILURE_THRESHOLD: z.coerce.number().int().positive().default(5),
  CIRCUIT_FAILURE_WINDOW_MS: z.coerce.number().int().positive().default(30000),
  CIRCUIT_BASE_BACKOFF_MS: z.coerce.number().int().positive().default(5000),
  CIRCUIT_MAX_BACKOFF_MS: z.coerce.number().int().positive().default(60000),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(30000),
  CACHE_SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.94),
  CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
  ADMIN_API_KEY: z.string().min(1).default('fg_admin_local_key_12345'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
});

export const EnvConfigSchema = EnvRawSchema.superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && env.ADMIN_API_KEY === 'fg_admin_local_key_12345') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ADMIN_API_KEY'],
      message: 'ADMIN_API_KEY must be overridden in production.',
    });
  }
  if (env.CIRCUIT_MAX_BACKOFF_MS < env.CIRCUIT_BASE_BACKOFF_MS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CIRCUIT_MAX_BACKOFF_MS'],
      message: 'CIRCUIT_MAX_BACKOFF_MS must be >= CIRCUIT_BASE_BACKOFF_MS.',
    });
  }
});

export type EnvConfig = z.infer<typeof EnvConfigSchema>;

export function parseEnvConfig(rawEnv: Record<string, string | undefined> = process.env): EnvConfig {
  const result = EnvConfigSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid gateway environment configuration: ${formatted}`);
  }
  return result.data;
}
