export function MetricCard({
  label,
  value,
  tone = 'text-zinc-100',
}: {
  label: string;
  value: string | number;
  tone?: string;
}) {
  return (
    <div className="rounded-md border border-zinc-800 bg-zinc-950/60 px-3 py-2.5">
      <p className="font-mono text-[11px] text-zinc-400">{label}</p>
      <p className={`font-mono text-lg font-semibold ${tone}`}>{value}</p>
    </div>
  );
}
