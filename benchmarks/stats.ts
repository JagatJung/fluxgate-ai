import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BenchmarkReportSchema, summarizeLatencies, type BenchmarkReport } from '@fluxgate/shared';

export { summarizeLatencies };

const RESULTS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'results');

function buildMarkdownTable(
  report: BenchmarkReport,
  headers: readonly string[],
  rows: ReadonlyArray<readonly string[]>,
): string {
  const headerLine = `| ${headers.join(' | ')} |`;
  const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
  const bodyLines = rows.map((row) => `| ${row.join(' | ')} |`);
  const notesLines = report.notes.map((note) => `- ${note}`);
  return [
    `# Benchmark: ${report.scenario}`,
    '',
    `- Started: ${report.startedAt}`,
    `- Finished: ${report.finishedAt}`,
    `- Duration: ${report.durationMs} ms`,
    `- p50 / p95 / p99: ${report.p50LatencyMs}ms / ${report.p95LatencyMs}ms / ${report.p99LatencyMs}ms`,
    '',
    headerLine,
    sepLine,
    ...bodyLines,
    '',
    '## Notes',
    ...notesLines,
    '',
  ].join('\n');
}

export async function writeBenchmarkArtifact(
  report: BenchmarkReport,
  headers: readonly string[],
  rows: ReadonlyArray<readonly string[]>,
): Promise<{ jsonPath: string; mdPath: string }> {
  const validated = BenchmarkReportSchema.parse(report);
  await mkdir(RESULTS_DIR, { recursive: true });
  const stamp = validated.startedAt.replace(/[:.]/g, '-');
  const jsonPath = join(RESULTS_DIR, `${validated.scenario}-${stamp}.json`);
  const mdPath = join(RESULTS_DIR, `${validated.scenario}-${stamp}.md`);
  await writeFile(jsonPath, JSON.stringify(validated, null, 2), 'utf8');
  await writeFile(mdPath, buildMarkdownTable(validated, headers, rows), 'utf8');
  return { jsonPath, mdPath };
}
