interface MetricCardProps {
  label: string;
  value: string | number;
  tone?: string;
}

export function MetricCard({ label, value, tone = 'text-[#16191f]' }: MetricCardProps) {
  return (
    <div className="rounded-[2px] border border-[#d5dbdb] bg-white px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#545b64]">{label}</p>
      <p className={`mt-1 font-mono text-[18px] font-bold leading-tight ${tone}`}>{value}</p>
    </div>
  );
}
