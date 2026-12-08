# Observability Console UI Rules

## 1. Design Language: AWS Management Console + Swagger UI
- Utilitarian, high-density engineering aesthetic modeled on **AWS Management Console (Cloudscape / CloudWatch)** and **Swagger UI / OpenAPI**.
- **Prohibited Visual Tropes:** Zero `backdrop-blur`, zero `box-shadow` glows, zero `bg-gradient-*` backgrounds, zero oversized rounded cards (`rounded-xl`/`rounded-2xl`/`rounded-3xl`), and zero decorative animations.
- **Surface Palette:**
  - Global Top Utility Header: `#0f1b2a` (`42px` height, `1px solid #232f3e` bottom border, `#ffffff` text).
  - Page Canvas Background: `#f2f3f3` (Cloudscape light gray).
  - Container / Panel Surface: `#ffffff` with `1px solid #d5dbdb` border, `2px`–`4px` border radius, zero drop shadows.
  - Sub-Header / Table Header Surface: `#fafafa` with `1px solid #eaeded` divider.
  - Primary AWS Action Button: `#ec7211` (hover `#eb5f07`), `#ffffff` bold `13px` text, `2px` radius, `30px` height.
  - Secondary Utility Button: `#ffffff`, `1px solid #545b64` border, `#16191f` `13px` text, `2px` radius, `30px` height.
- **Typography:**
  - UI Labels & Headers: Clean sans (`Inter`, `-apple-system`, `Segoe UI`, `sans-serif`), `#16191f` primary text, `#545b64` secondary metadata.
  - Telemetry, Headers, Payloads & Metrics: `JetBrains Mono` / `ui-monospace` with `tabular-nums` for latencies (`ms`), similarity scores, token counts, HTTP codes, and JSON payloads.
- **Semantic Status Colors (Flat Enterprise Badges, No Glows):**
  - Healthy / `200` / `CLOSED` / `HIT`: text `#037f0c`, tint `#f2f8f0`, border `#037f0c`.
  - Warning / `HALF-OPEN` / `MISS` / High Latency: text `#8d6605`, tint `#fffce8`, border `#8d6605`.
  - Error / `429` / `5xx` / `OPEN`: text `#d13212`, tint `#fdf3f1`, border `#d13212`.
  - Swagger Method Badges: `POST` (`#49cc90`), `GET` (`#61affe`), `ADMIN` (`#fca130`) with `#ffffff` bold monospace text.
- **CloudWatch Charts:** White `#ffffff` plot area, `1px solid #eaeded` horizontal gridlines, solid `2px` lines (`#0073bb` AWS blue, `#d13212` red, `#037f0c` green) with zero gradient area fills.

## 2. Data Flow & State Hygiene
- Keep all HTTP calls in `apps/console/src/api/` validated with `@fluxgate/shared` Zod schemas (zero raw `fetch` inside UI components).
- Manage `/v1/telemetry/stream` SSE connections inside a single dedicated hook (`useTelemetryStream`) with automatic reconnect backoff and a capped 200-event ring buffer.
- Never mutate chart arrays in place; batch high-frequency SSE updates cleanly (100ms flush interval) during 50-request burst simulations.

## 3. Code & File Guardrails
- Obey `AGENTS.md`: strict TypeScript, zero `any`, max **200 lines** per `.ts`/`.tsx` file, and concise functions (< 20 lines target, 30 lines hard cap).
- Provide a persistent **Demo Traffic Generator** toggle in the top utility header and immediate visual feedback on all interactive controls.
