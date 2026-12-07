# Gateway Systems Invariants

## 1. GCRA Rate Limiting (Redis Lua)
- Enforce **RPS** and **TPM** atomically inside a single Redis Lua script (`gcra.lua`) using `EVALSHA` with automatic `NOSCRIPT` reload.
- Always derive current time inside Lua via `redis.call('TIME')` (never trust application-server wall clocks).
- Check BOTH dimensions (`t >= tat - burst`) before mutating EITHER key. A rejection on TPM must never consume RPS capacity and vice versa.
- Set TTL on every rate-limit key to `ceil((tat - now) / 1000) + 60` seconds to prevent memory leaks.
- Always attach `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` (on 429) headers.
- Run post-stream TPM reconciliation in a `finally` block using actual emitted token counts, including partial streams terminated via `AbortController`.

## 2. Semantic Cache (`pgvector` HNSW)
- Always filter queries by `cache_namespace`, `embedder_model`, and `expires_at > NOW()`.
- Use cosine similarity `1 - (prompt_embedding <=> $1::vector)` backed by `hnsw (prompt_embedding vector_cosine_ops)`.
- Bypass cache automatically if `x-cache-bypass: true`, `temperature > 0.7`, `tools` are supplied, or multi-turn history exceeds single-turn cache policy.
- Replayed cache hits must stream valid OpenAI `data: {...}\n\n` SSE chunks ending with `data: [DONE]\n\n`, targeting <15ms TTFT, and set `X-Cache-Status: HIT` and `X-Cache-Similarity`.

## 3. SSE Proxy & Circuit Breaker
- Propagate HTTP request close/abort events immediately to an `AbortController` passed into every `LlmProvider`.
- Failover between providers is ONLY permitted **before** HTTP `200` headers / first SSE chunk are sent.
- Circuit states (`CLOSED`, `OPEN`, `HALF-OPEN`) must be tracked per provider with rolling failure windows and jittered exponential backoff.
- Never block the response stream waiting for `request_logs` DB writes or cache writebacks; run persistence asynchronously with structured error logging.