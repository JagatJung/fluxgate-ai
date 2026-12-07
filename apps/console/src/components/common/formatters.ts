export function formatMs(valueMs: number): string {
  return `${valueMs}ms`;
}

export function formatUsd(amountUsd: number): string {
  return `$${amountUsd.toFixed(4)}`;
}

export function formatPct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function formatTime(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleTimeString();
}
