import type { ReactNode } from 'react';

interface PanelSectionProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function PanelSection({ title, subtitle, action, children }: PanelSectionProps) {
  return (
    <section className="aws-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaeded] bg-[#fafafa] px-4 py-2.5">
        <div>
          <h2 className="text-[14px] font-bold text-[#16191f]">{title}</h2>
          {subtitle && <p className="text-[12px] text-[#545b64]">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}
