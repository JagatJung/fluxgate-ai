# Benchmark: circuit_breaker_failover

- Started: 2026-12-07T16:10:47.937Z
- Finished: 2026-12-07T16:10:48.568Z
- Duration: 630.51 ms
- p50 / p95 / p99: 18.69ms / 27.99ms / 29.71ms

| Metric | Value |
| --- | --- |
| Total Requests Served | 40 / 40 (100% pre-TTFT failover) |
| Primary Errors Before Trip | 3 |
| Final Primary Circuit State | OPEN |
| p50 / p95 / p99 Failover Latency | 18.69ms / 27.99ms / 29.71ms |

## Notes
- Primary errors before OPEN: 3 (threshold=3)
- Final ollama circuit state: OPEN
