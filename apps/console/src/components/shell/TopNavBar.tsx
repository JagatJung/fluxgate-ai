import { Activity, KeyRound, Play, Square } from 'lucide-react';
import type { StreamConnectionState } from '../../hooks/useTelemetryStream.js';

interface TopNavBarProps {
  connectionState: StreamConnectionState;
  demoEnabled: boolean;
  demoTicks: number;
  demoError: string | null;
  onToggleDemo: () => void;
}

const STREAM_DOT: Record<StreamConnectionState, string> = {
  connected: 'bg-[#037f0c]',
  connecting: 'bg-[#8d6605]',
  reconnecting: 'bg-[#d13212]',
};

function detectEnvLabel(): string {
  const url = (import.meta.env.VITE_GATEWAY_URL as string | undefined) ?? '';
  return url.includes('localhost') || url.includes('127.0.0.1') || url === '' ? 'env: local-docker' : 'env: cloud-demo';
}

function TopNavControls(props: TopNavBarProps) {
  const btnCls = props.demoEnabled
    ? 'bg-[#ec7211] text-white hover:bg-[#eb5f07]'
    : 'border border-[#545b64] bg-[#232f3e] text-white hover:bg-[#2d3b4e]';
  return (
    <div className="flex items-center gap-3 text-[11px]">
      <span className="hidden items-center gap-1.5 rounded-[2px] border border-[#232f3e] bg-[#162538] px-2 py-0.5 font-mono text-[#d5dbdb] md:inline-flex">
        <Activity className="h-3 w-3 text-[#ec7211]" />
        <span className={`h-1.5 w-1.5 rounded-full ${STREAM_DOT[props.connectionState]}`} />
        SSE: {props.connectionState}
      </span>
      <span className="hidden rounded-[2px] border border-[#232f3e] bg-[#162538] px-2 py-0.5 font-mono text-[#d5dbdb] lg:inline">
        {detectEnvLabel()}
      </span>
      <span className="hidden items-center gap-1 font-mono text-[#aab7b8] xl:inline-flex">
        <KeyRound className="h-3 w-3" />fg_demo_local...
      </span>
      {props.demoError && <span className="hidden font-mono text-[#ff8a75] lg:inline" title={props.demoError}>demo err</span>}
      <button type="button" onClick={props.onToggleDemo} className={`inline-flex h-[26px] items-center gap-1.5 rounded-[2px] px-2.5 text-[12px] font-bold ${btnCls}`}>
        {props.demoEnabled ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
        <span>{props.demoEnabled ? `Stop Demo (${props.demoTicks})` : 'Demo Traffic'}</span>
      </button>
    </div>
  );
}

export function TopNavBar(props: TopNavBarProps) {
  return (
    <header className="flex h-[42px] w-full items-center justify-between border-b border-[#232f3e] bg-[#0f1b2a] px-4 text-white">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-[1px] bg-[#ec7211]" />
          <span className="text-[14px] font-bold tracking-tight text-white">FluxGate AI</span>
        </div>
        <span className="hidden text-[#8d99a6] sm:inline">|</span>
        <span className="hidden text-[12px] font-medium text-[#d5dbdb] sm:inline">API Gateway &amp; Semantic Cache</span>
      </div>
      <TopNavControls {...props} />
    </header>
  );
}
