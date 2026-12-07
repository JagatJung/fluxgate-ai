# Benchmark: gcra_vs_fixed_window

- Started: 2026-12-07T16:10:47.650Z
- Finished: 2026-12-07T16:10:47.666Z
- Duration: 15.29 ms
- p50 / p95 / p99: 0.35ms / 0.45ms / 0.45ms

| Algorithm | Allowed | Rejected 429 | Boundary Overshoot |
| --- | --- | --- | --- |
| Atomic Redis Lua GCRA | 16 | 84 | 0 |
| Fixed-Window INCR+EXPIRE | 30 | 70 | 5 |

## Notes
- Execution mode: in-memory (Redis offline)
- Boundary burst (50 at :59 + 50 at :01): GCRA allowed=16, Fixed-Window allowed=30
