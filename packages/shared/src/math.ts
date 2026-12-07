export function computePercentile(sortedAsc: readonly number[], percentile: number): number {
  if (sortedAsc.length === 0) {
    return 0;
  }
  const rank = Math.ceil((percentile / 100) * sortedAsc.length) - 1;
  const clampedIndex = Math.max(0, Math.min(sortedAsc.length - 1, rank));
  return Number((sortedAsc[clampedIndex] ?? 0).toFixed(2));
}

export function summarizeLatencies(rawSamples: readonly number[]): {
  p50: number;
  p95: number;
  p99: number;
  avg: number;
} {
  const sorted = [...rawSamples].sort((a, b) => a - b);
  const sum = sorted.reduce((total, sample) => total + sample, 0);
  const avg = sorted.length === 0 ? 0 : Number((sum / sorted.length).toFixed(2));
  return {
    p50: computePercentile(sorted, 50),
    p95: computePercentile(sorted, 95),
    p99: computePercentile(sorted, 99),
    avg,
  };
}
