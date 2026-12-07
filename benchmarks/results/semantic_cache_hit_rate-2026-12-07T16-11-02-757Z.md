# Benchmark: semantic_cache_hit_rate

- Started: 2026-12-07T16:11:02.757Z
- Finished: 2026-12-07T16:11:03.029Z
- Duration: 271.94 ms
- p50 / p95 / p99: 10.07ms / 21.43ms / 21.69ms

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
