# Benchmark: circuit_breaker_failover

- Started: 2026-12-07T16:11:03.036Z
- Finished: 2026-12-07T16:11:03.679Z
- Duration: 642.54 ms
- p50 / p95 / p99: 17.48ms / 29.43ms / 30.05ms

| Metric | Value |
| --- | --- |
| Total Requests Served | 40 / 40 (100% pre-TTFT failover) |
| Primary Errors Before Trip | 3 |
| Final Primary Circuit State | OPEN |
| p50 / p95 / p99 Failover Latency | 17.48ms / 29.43ms / 30.05ms |

## Notes
- Primary errors before OPEN: 3 (threshold=3)
- Final ollama circuit state: OPEN
