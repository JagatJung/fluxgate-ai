import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { HashEmbedder } from '../src/cache/hash-embedder.service.js';
import { toPgVectorLiteral } from '../src/common/vector-sql.helper.js';

const DEMO_API_KEY = 'fg_demo_local_key_12345';
const DEMO_KEY_ID = 'key_demo_local';
const DEMO_MODEL = 'gpt-4o-mini';

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function computeDemoCacheNamespace(): string {
  const serialized = JSON.stringify([DEMO_KEY_ID, DEMO_MODEL, '', null]);
  return sha256Hex(serialized);
}

async function seedDemoApiKey(prisma: PrismaClient): Promise<void> {
  const keyHash = sha256Hex(DEMO_API_KEY);
  await prisma.apiKey.upsert({
    where: { keyHash },
    update: { isActive: true, rpsLimit: 10, rpsBurst: 20, tpmLimit: 60000, tpmBurst: 120000 },
    create: {
      id: DEMO_KEY_ID,
      name: 'FluxGate Demo Local Key',
      keyHash,
      keyPrefix: 'fg_demo_',
      isActive: true,
      rpsLimit: 10,
      rpsBurst: 20,
      tpmLimit: 60000,
      tpmBurst: 120000,
    },
  });
}

async function seedSemanticCache(prisma: PrismaClient): Promise<void> {
  const embedder = new HashEmbedder();
  const cacheNamespace = computeDemoCacheNamespace();
  const samples = [
    {
      id: 'cache_seed_gcra',
      prompt: 'Explain how GCRA rate limiting works in Redis',
      answer: 'GCRA tracks a theoretical arrival time (TAT) per key using atomic Redis Lua scripts.',
    },
    {
      id: 'cache_seed_hnsw',
      prompt: 'What is pgvector HNSW indexing used for?',
      answer: 'pgvector HNSW builds a hierarchical navigable small-world graph for fast cosine search.',
    },
  ];
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  for (const item of samples) {
    const vectorLiteral = toPgVectorLiteral(await embedder.embed(item.prompt));
    const payload = JSON.stringify({ id: `chatcmpl-${item.id}`, model: DEMO_MODEL, content: item.answer });
    await prisma.$executeRaw`
      INSERT INTO "semantic_cache_entries" (
        "id", "cache_namespace", "embedder_model", "prompt_text",
        "prompt_embedding", "response_payload", "model",
        "prompt_tokens", "completion_tokens", "hit_count", "expires_at"
      ) VALUES (
        ${item.id}, ${cacheNamespace}, ${embedder.modelName}, ${item.prompt},
        ${vectorLiteral}::vector, ${payload}::jsonb, ${DEMO_MODEL},
        12, 24, 0, ${expiresAt}
      )
      ON CONFLICT ("id") DO UPDATE SET
        "cache_namespace" = EXCLUDED."cache_namespace",
        "embedder_model" = EXCLUDED."embedder_model",
        "prompt_text" = EXCLUDED."prompt_text",
        "prompt_embedding" = EXCLUDED."prompt_embedding",
        "response_payload" = EXCLUDED."response_payload",
        "expires_at" = EXCLUDED."expires_at"
    `;
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await seedDemoApiKey(prisma);
    await seedSemanticCache(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('Failed to seed FluxGate database:', err);
  process.exit(1);
});
