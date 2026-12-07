# AGENTS.md — FluxGate AI Engineering Constitution

## 1. Mission
Build **FluxGate AI**, a self-hosted, OpenAI-compatible AI API gateway with atomic Redis Lua GCRA rate limiting, `pgvector` HNSW semantic caching, circuit-breaker failover, and a React Observability & Chaos Console.

## 2. Monorepo Topology
- Package manager: `pnpm` workspaces (`apps/*`, `packages/*`).
- `packages/shared`: Pure TypeScript + Zod contracts (DTOs, telemetry events, circuit states, rate-limit headers). Zero runtime framework dependencies.
- `apps/gateway`: NestJS + TypeScript backend, `ioredis` + Lua scripts, Prisma ORM + raw typed SQL for `pgvector`, Ollama / OpenAI / ChaosMock adapters.
- `apps/console`: React + TypeScript + Vite + Tailwind CSS + TanStack Query + Recharts developer console.
- `benchmarks/`: Reproducible CLI benchmark runners outputting JSON and Markdown tables.

## 3. Hard Coding Standards (Zero Exceptions)
- **Strict TypeScript:** `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitAny": true`, `"exactOptionalPropertyTypes": true`.
- **Zero `any`:** Never use `any`, `@ts-ignore`, or `as unknown as T` workarounds. Use `unknown` + Zod validation or explicit type guards.
- **File Size Cap:** Maximum **200 lines** per source file (excluding generated Prisma clients and test fixtures). Split responsibilities immediately when approaching 180 lines.
- **Function Size Cap:** Target **under 20 lines** per function/method; hard cap at 30 lines. Extract pure helpers aggressively.
- **Architecture Style:**
  - `apps/gateway`:  NestJS dependency injection, constructor-injected interfaces (Depend on abstractions: `LlmProvider`, `Embedder`, `RateLimiter`).
  - `apps/console`: Clean functional components, custom hooks for SSE/state, zero raw `fetch` inside UI components.
- **Dual-Mode Compatibility:** Every feature must work in both:
  1. **Local Mode:** Docker Postgres (`pgvector`) + Docker Redis + Local Ollama.
  2. **Zero-Cost Cloud Demo Mode:** Managed Postgres (`pgvector`) + Upstash Redis + `ChaosMockAdapter` + deterministic `HashEmbedder`.

## 4. Rule Modules
Always adhere to the specialized rules in `.agents/rules/`:
- `.agents/rules/gateway-systems.md` — GCRA Lua atomicity, `pgvector` safety, SSE & circuit-breaker invariants.
- `.agents/rules/console-ui.md` — Observability UI density, SSE subscription hygiene, Recharts performance.
- `.agents/rules/testing-and-benchmarks.md` — Deterministic Vitest concurrency/integration tests and benchmark reproducibility.

## 5. Verification Before Completing Any Task
Before declaring any phase or file complete, run:
1. `pnpm typecheck` (zero errors across all workspaces)
2. `pnpm lint` (zero warnings/errors, no `any`)
3. `pnpm test` (all unit & integration tests passing)
4. Verify no modified source file exceeds 200 lines.