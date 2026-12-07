# Testing and Benchmark Standards

## 1. Test Framework & Determinism
- Use **Vitest** (`vitest`) across all workspaces for unit, concurrency, and integration tests.
- Never write skipped tests (`it.skip`, `describe.skip`), `// TODO` tests, or empty placeholder assertions.
- Tests must be deterministic: inject controllable clocks, seeds, or `AbortController` hooks rather than relying on arbitrary `sleep` races where deterministic synchronization is possible.
- Integration tests for rate limiting and persistence must execute against real Docker Redis and Postgres (`pgvector`) instances—never mock Lua scripts or SQL vector operators to claim integration coverage.

## 2. Concurrency & Invariant Verification
- **GCRA Concurrency:** Verify parallel bursts (`50+` concurrent `Promise.all` requests) against Redis to guarantee zero race conditions, exact burst capacity enforcement, accurate `Retry-After`, and zero capacity bleed between RPS and TPM dimensions.
- **Post-Stream Reconciliation:** Explicitly test both full stream completion and mid-stream `AbortController` cancellations to verify TPM refunding inside `finally`.
- **Circuit Breaker:** Cover `CLOSED -> OPEN -> HALF-OPEN -> CLOSED` transitions, rolling failure window eviction, jittered exponential backoff bounds, and pre-TTFT-only failover behavior.
- **SSE Proxy:** Assert valid OpenAI `data: {...}\n\n` chunk framing, terminal `data: [DONE]\n\n`, client disconnect abort propagation, and terminal SSE error chunks on mid-stream provider faults.

## 3. Code Quality in Tests
- Apply strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `noImplicitAny`, `exactOptionalPropertyTypes`) in test files too—zero `any`, `@ts-ignore`, or `as unknown as T`.
- Keep test files clean and modular (<= 200 lines per source file where practical; extract reusable test harness factories into dedicated fixture files if needed).

## 4. Benchmark Reproducibility (`benchmarks/`)
- Output structured JSON artifacts alongside human-readable Markdown summary tables.
- Record fixed configuration parameters (concurrency, target RPS/TPM, burst size, dataset size, embedder model) and compute reproducible percentile metrics (`p50`, `p95`, `p99`, TTFT, cache hit rate, rate-limit overshoot count).
- Compare atomic Redis Lua GCRA against the naive Fixed-Window baseline under synchronized boundary burst traffic.
