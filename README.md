# FluxGate AI

**FluxGate AI** is a self-hosted, OpenAI-compatible AI API gateway featuring atomic Redis Lua GCRA rate limiting, `pgvector` HNSW semantic caching, circuit-breaker failover, real-time SSE telemetry, and a React Observability & Chaos Console.

---

## Architecture

```mermaid
flowchart LR
  Client["Client / OpenAI SDK"] -->|"POST /v1/chat/completions"| Auth["ApiKeyAuthGuard + GcraRateLimitGuard"]
  Console["React Console (Vite + Recharts)"] -->|"GET /v1/telemetry/stream (SSE)"| Telemetry["TelemetryBus & Summary"]
  Console -->|"POST /admin/chaos & /admin/benchmarks/run"| Admin["Admin & Chaos Control"]
  Auth -->|"EVALSHA gcra.lua (RPS + TPM)"| Redis[("Redis 7")]
  Auth --> CacheLookup["SemanticCacheService"]
  CacheLookup -->|"HNSW <=> Cosine Lookup"| Postgres[("Postgres 16 + pgvector")]
  CacheLookup -->|"HIT (<15ms Replay)"| Client
  CacheLookup -->|"MISS / BYPASS"| Router["ProviderRouter + CircuitBreaker"]
  Router -->|"Pre-TTFT Failover"| Providers["Ollama / OpenAI / ChaosMock"]
  Providers -->|"finally: reconcile.lua + async request_logs"| Redis
  Providers --> Telemetry
```

---

## Quick Start

### 1. Local Mode (Docker Postgres + Redis + Ollama)

```bash
cp .env.example .env
pnpm install
docker compose up -d
pnpm --filter @fluxgate/shared build
pnpm --filter gateway prisma migrate dev
pnpm --filter gateway prisma db seed
ollama pull nomic-embed-text
ollama pull llama3.2
pnpm dev
```

- Gateway listens on `http://localhost:3000`
- React Observability Console runs on `http://localhost:5173`
- Seeded demo API key: `fg_demo_local_key_12345`

### 2. Zero-Cost Cloud Demo Mode (Neon/Supabase + Upstash + Render/Fly + Vercel)

1. Provision a free PostgreSQL database with `pgvector` enabled (Neon or Supabase) and run `pnpm --filter gateway prisma migrate deploy && pnpm --filter gateway prisma db seed`.
2. Provision a free Redis instance (Upstash Redis) and set `REDIS_URL`.
3. Deploy `apps/gateway/Dockerfile` to Render or Fly.io with:
   - `NODE_ENV=production`
   - `GATEWAY_MODE=demo`
   - `EMBEDDER_MODE=hash` (uses deterministic 768-dim L2-normalized `HashEmbedder`, zero GPU or OpenAI embedding cost)
   - `ADMIN_API_KEY=<strong-secret>`
4. Deploy `apps/console` to Vercel (`apps/console/vercel.json`) with `VITE_GATEWAY_URL=https://your-gateway-host`.
5. Click **Interactive Demo Mode** in the header to stream live traffic, semantic cache hits, GCRA burst comparisons, and chaos failover transitions.

---

## OpenAI TypeScript SDK Drop-In Snippet

```ts
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: 'http://localhost:3000/v1',
  apiKey: 'fg_demo_local_key_12345',
});

const stream = await client.chat.completions.create({
  model: 'gpt-4o-mini',
  stream: true,
  messages: [{ role: 'user', content: 'Explain how GCRA rate limiting works in Redis.' }],
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? '');
}
```

---

## Empirical Benchmarks

Run the suite with `pnpm bench` (individual scripts: `pnpm bench:gcra`, `pnpm bench:cache`, `pnpm bench:failover`). Artifacts are written as JSON and Markdown tables to `benchmarks/results/`.

Measured output from `pnpm bench` (executed in `in-memory` / `in-process` fallback mode with Docker Redis and Postgres offline):

### 1. GCRA vs. Fixed-Window Boundary Burst (`:59` -> `:01` rollover, `rpsLimit=10`, `burst=15`)

| Algorithm | Allowed | Rejected 429 | Boundary Overshoot |
| --- | --- | --- | --- |
| Atomic Redis Lua GCRA | 16 | 84 | 0 |
| Fixed-Window INCR+EXPIRE | 30 | 70 | 5 |

### 2. Semantic Cache Latency & Precision Sweep (`10,000` x `768-dim` `HashEmbedder` vectors)

- `p50 / p95 / p99` in-process scan latency: `10.07ms / 21.43ms / 21.69ms` vs. `180.00ms` simulated upstream baseline.

| Threshold ($\theta$) | Hit Rate | False Positive Rate |
| --- | --- | --- |
| 0.85 | 100% | 0% |
| 0.88 | 33% | 0% |
| 0.90 | 0% | 0% |
| 0.94 | 0% | 0% |
| 0.98 | 0% | 0% |

### 3. Circuit-Breaker Pre-TTFT Failover (`40` requests, outage injected at request 10)

| Metric | Value |
| --- | --- |
| Total Requests Served | 40 / 40 (100% pre-TTFT failover) |
| Primary Errors Before Trip | 3 |
| Final Primary Circuit State | OPEN |
| p50 / p95 / p99 Failover Latency | 17.48ms / 29.43ms / 30.05ms |

---

## Architecture Decision Records (ADRs)

### ADR-001: Atomic Redis Lua GCRA over Sliding-Window Logs and Fixed Windows
- **Context:** Multi-replica gateways racing on `INCR + EXPIRE` permit up to 2x burst spikes across minute boundaries (`:59` -> `:01`), while sliding-window sorted sets consume $O(N)$ memory per request.
- **Decision:** Enforce both RPS and TPM in a single `EVALSHA` script (`gcra.lua`) using Redis's authoritative `TIME` clock, verifying `t >= tat - burst` for both dimensions before mutating either key.
- **Consequences:** $O(1)$ key storage per API key, zero cross-dimension bleed on 429 rejections, and automatic key expiration via `ceil((tat - now) / 1e6) + 60` TTL.

### ADR-002: `pgvector` HNSW inside PostgreSQL over a Standalone Vector Database
- **Context:** Running a separate vector database adds operational complexity, synchronization lag, and extra hosting cost in self-hosted and free-tier deployments.
- **Decision:** Co-locate `semantic_cache_entries` and `cms_documents` (`vector(768)`) in PostgreSQL 16 with `pgvector` HNSW cosine indexes (`vector_cosine_ops`), scoped by `cache_namespace`, `embedder_model`, and `expires_at > NOW()`.
- **Consequences:** Single transactional data store for API keys, request logs, semantic cache, and CMS documents with <15ms cache replay TTFT and zero cross-service drift.

### ADR-003: Pre-Flight Token Estimation with Post-Stream Reconciliation and `AbortController` Propagation
- **Context:** LLM SSE streams have unknown completion token counts prior to generation, and clients frequently cancel streams mid-flight.
- **Decision:** Reserve estimated prompt + bounded output tokens in GCRA pre-flight, bind HTTP request/response `close` listeners to an `AbortController` passed into every `LlmProvider`, restrict provider failover strictly to pre-TTFT errors, and run `reconcile.lua` inside a `finally` block using exact emitted tokens.
- **Consequences:** Accurate token accounting without over-charging aborted streams, immediate upstream cancellation on client disconnect, and clean OpenAI SSE framing without mid-stream duplicate chunks.
