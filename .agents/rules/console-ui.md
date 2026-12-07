# Observability Console UI Rules

## 1. Design Language
- High-density dark developer console aesthetic inspired by Vercel, PostHog, and Sentry.
- Monospace typography (`JetBrains Mono` / `ui-monospace`) for latency metrics, similarity scores, status codes, tokens, and headers.
- Strict semantic color palette: Emerald (`200` / `CLOSED` / `HIT`), Amber (`HALF-OPEN` / latency warning), Rose (`429` / `5xx` / `OPEN`), Slate/Zinc surfaces with subtle 1px borders.

## 2. Data Flow & State Hygiene
- Keep all API calls in `apps/console/src/api/` validated with `@fluxgate/shared` Zod schemas.
- Manage `/v1/telemetry/stream` SSE connections inside a single dedicated hook (`useTelemetryStream`) with automatic reconnect backoff and a capped ring buffer (max 200 live rows in memory to prevent browser lag).
- Never mutate chart arrays in place; batch high-frequency SSE updates cleanly (e.g., 100ms throttle or ring buffer) during 50-request burst simulations.

## 3. Reviewer Demo Ergonomics
- Provide a persistent **Demo Mode** toggle in the header that generates realistic traffic (paraphrased prompts, periodic bursts, and optional chaos events) with one click.
- Every control (threshold slider, 50-request burst button, provider fault toggles) must show immediate visual feedback and live metric changes without requiring page reloads.