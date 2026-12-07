# Benchmark: circuit_breaker_failover

- Started: 2026-12-07T16:19:45.312Z
- Finished: 2026-12-07T16:19:45.836Z
- Duration: 523.57 ms
- p50 / p95 / p99: 15.79ms / 20.87ms / 36.75ms

| Metric | Value |
| --- | --- |
| Total Requests Served | 40 / 40 (100% pre-TTFT failover) |
| Primary Errors Before Trip | 3 |
| Final Primary Circuit State | OPEN |
| p50 / p95 / p99 Failover Latency | 15.79ms / 20.87ms / 36.75ms |

## Notes
- Primary errors before OPEN: 3 (threshold=3)
- Final ollama circuit state: OPEN
