import { RefreshCw, Trash2, Zap } from 'lucide-react';

interface PageHeaderProps {
  sectionTitle: string;
  isBurstRunning: boolean;
  onRefresh: () => void;
  onClearBuffer: () => void;
  onRunBurst: () => void;
}

function HeaderActions({ isBurstRunning, onRefresh, onClearBuffer, onRunBurst }: Omit<PageHeaderProps, 'sectionTitle'>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={onRefresh} className="aws-btn-secondary">
        <RefreshCw className="h-3.5 w-3.5" /><span>Refresh</span>
      </button>
      <button type="button" onClick={onClearBuffer} className="aws-btn-secondary">
        <Trash2 className="h-3.5 w-3.5" /><span>Clear Buffer</span>
      </button>
      <button type="button" disabled={isBurstRunning} onClick={onRunBurst} className="aws-btn-primary">
        <Zap className="h-3.5 w-3.5" /><span>{isBurstRunning ? 'Running Burst...' : 'Run Burst'}</span>
      </button>
    </div>
  );
}

export function PageHeader(props: PageHeaderProps) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[#d5dbdb] pb-3">
      <div>
        <p className="mb-1 text-[11px] font-medium text-[#545b64]">
          FluxGate AI &gt; API Gateway &gt; <span className="text-[#16191f]">{props.sectionTitle}</span>
        </p>
        <h1 className="text-[18px] font-bold leading-tight text-[#16191f]">{props.sectionTitle}</h1>
      </div>
      <HeaderActions
        isBurstRunning={props.isBurstRunning}
        onRefresh={props.onRefresh}
        onClearBuffer={props.onClearBuffer}
        onRunBurst={props.onRunBurst}
      />
    </div>
  );
}
