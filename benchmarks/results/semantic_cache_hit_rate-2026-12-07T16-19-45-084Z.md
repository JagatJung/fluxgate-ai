# Benchmark: semantic_cache_hit_rate

- Started: 2026-12-07T16:19:45.084Z
- Finished: 2026-12-07T16:19:45.309Z
- Duration: 224.94 ms
- p50 / p95 / p99: 9.21ms / 11.24ms / 11.42ms

| Threshold (theta) | Hit Rate | False Positive Rate |
| --- | --- | --- |
| 0.85 | 100% | 0% |
| 0.88 | 33% | 0% |
| 0.90 | 0% | 0% |
| 0.94 | 0% | 0% |
| 0.98 | 0% | 0% |

## Notes
- Corpus size: 10,000 x 768-dim L2-normalized HashEmbedder vectors (in-process scan; Postgres offline)
- Simulated upstream TTFT baseline: 180.00ms
