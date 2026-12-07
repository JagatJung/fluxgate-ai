export type ConsoleTabId = 'waterfall' | 'gcra' | 'cache' | 'chaos' | 'benchmarks';

const TABS: ReadonlyArray<{ id: ConsoleTabId; label: string }> = [
  { id: 'waterfall', label: 'SSE Waterfall' },
  { id: 'gcra', label: 'GCRA Simulator' },
  { id: 'cache', label: 'Semantic Cache' },
  { id: 'chaos', label: 'Provider Chaos' },
  { id: 'benchmarks', label: 'Benchmarks' },
];

function TabButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  const cls = active ? 'border-emerald-400 text-emerald-300' : 'border-transparent text-zinc-400 hover:text-zinc-200';
  return (
    <button type="button" onClick={onClick} className={`border-b-2 px-4 py-2.5 font-mono text-xs font-medium transition ${cls}`}>
      {label}
    </button>
  );
}

export function TabNav({ activeTab, onSelect }: { activeTab: ConsoleTabId; onSelect: (tab: ConsoleTabId) => void }) {
  return (
    <nav className="border-b border-zinc-800 bg-zinc-900/40">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6">
        {TABS.map((tab) => (
          <TabButton key={tab.id} label={tab.label} active={tab.id === activeTab} onClick={() => onSelect(tab.id)} />
        ))}
      </div>
    </nav>
  );
}
