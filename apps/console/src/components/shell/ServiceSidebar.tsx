import { ChevronLeft, ChevronRight } from 'lucide-react';

export type ConsoleSectionId = 'monitoring' | 'swagger' | 'gcra' | 'cache' | 'chaos' | 'benchmarks';

export interface NavItem {
  id: ConsoleSectionId;
  label: string;
  breadcrumb: string;
}

export const CONSOLE_NAV_ITEMS: readonly NavItem[] = [
  { id: 'monitoring', label: 'Monitoring & Request Logs', breadcrumb: 'Monitoring & Request Logs' },
  { id: 'swagger', label: 'API Sandbox (Swagger)', breadcrumb: 'API Sandbox (Swagger)' },
  { id: 'gcra', label: 'Rate Limiting (GCRA)', breadcrumb: 'Rate Limiting (GCRA)' },
  { id: 'cache', label: 'Semantic Cache (pgvector)', breadcrumb: 'Semantic Cache (pgvector)' },
  { id: 'chaos', label: 'Upstream Providers & Chaos', breadcrumb: 'Upstream Providers & Chaos' },
  { id: 'benchmarks', label: 'Benchmarks', breadcrumb: 'Benchmarks' },
];

function SidebarNavList({ activeSection, onSelect }: { activeSection: ConsoleSectionId; onSelect: (id: ConsoleSectionId) => void }) {
  return (
    <nav className="py-2" aria-label="Primary sections">
      {CONSOLE_NAV_ITEMS.map((item) => {
        const active = item.id === activeSection;
        const cls = active
          ? 'border-[#ec7211] bg-[#fafafa] font-bold text-[#16191f]'
          : 'border-transparent font-normal text-[#545b64] hover:bg-[#fafafa] hover:text-[#16191f]';
        return (
          <button key={item.id} type="button" onClick={() => onSelect(item.id)} className={`flex w-full items-center border-l-[3px] px-3 py-2 text-left text-[13px] ${cls}`}>
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

export function ServiceSidebar(props: {
  activeSection: ConsoleSectionId;
  collapsed: boolean;
  onSelect: (id: ConsoleSectionId) => void;
  onToggleCollapse: () => void;
}) {
  return (
    <aside className={`shrink-0 border-r border-[#d5dbdb] bg-white ${props.collapsed ? 'w-[42px]' : 'w-[220px]'}`}>
      <div className="flex h-[38px] items-center justify-between border-b border-[#eaeded] px-3">
        {!props.collapsed && <span className="text-[12px] font-bold uppercase tracking-wide text-[#545b64]">Gateway Console</span>}
        <button
          type="button"
          onClick={props.onToggleCollapse}
          aria-label={props.collapsed ? 'Expand navigation' : 'Collapse navigation'}
          className="ml-auto flex h-6 w-6 items-center justify-center rounded-[2px] text-[#545b64] hover:bg-[#fafafa] hover:text-[#16191f]"
        >
          {props.collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>
      {!props.collapsed && <SidebarNavList activeSection={props.activeSection} onSelect={props.onSelect} />}
    </aside>
  );
}
