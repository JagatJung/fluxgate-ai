import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const DEMO_API_KEY = 'fg_demo_local_key_12345';
const EMBEDDING_DIM = 768;

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function deterministicEmbeddingLiteral(text: string): string {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const digest = createHash('sha256').update(token).digest();
    for (let i = 0; i < 16; i += 1) {
      const idx = ((digest[i] ?? 0) * 31 + i * 17) % EMBEDDING_DIM;
      const sign = ((digest[i + 16] ?? 0) & 1) === 0 ? 1 : -1;
      vec[idx] = (vec[idx] ?? 0) + sign;
    }
  }
  const norm = Math.sqrt(vec.reduce((sum, val) => sum + val * val, 0)) || 1;
  const normalized = vec.map((val) => Number((val / norm).toFixed(6)));
  return `[${normalized.join(',')}]`;
}

async function seedDemoApiKey(prisma: PrismaClient): Promise<void> {
  const keyHash = sha256Hex(DEMO_API_KEY);
  await prisma.apiKey.upsert({
    where: { keyHash },
    update: { isActive: true, rpsLimit: 10, rpsBurst: 20, tpmLimit: 60000, tpmBurst: 120000 },
    create: {
      id: 'key_demo_local',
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
  const samples = [
    {
      id: 'cache_seed_gcra',
      prompt: 'Explain how GCRA rate limiting works in Redis.',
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
    const vectorLiteral = deterministicEmbeddingLiteral(item.prompt);
    const payload = JSON.stringify({
      id: `chatcmpl-${item.id}`,
      object: 'chat.completion',
      model: 'gpt-4o-mini',
      content: item.answer,
    });
    await prisma.$executeRaw`
      INSERT INTO "semantic_cache_entries" (
        "id", "cache_namespace", "embedder_model", "prompt_text",
        "prompt_embedding", "response_payload", "model",
        "prompt_tokens", "completion_tokens", "hit_count", "expires_at"
      ) VALUES (
        ${item.id}, 'default', 'hash-v1', ${item.prompt},
        ${vectorLiteral}::vector, ${payload}::jsonb, 'gpt-4o-mini',
        12, 24, 0, ${expiresAt}
      )
      ON CONFLICT ("id") DO NOTHING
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
