import { ChevronDown, ChevronRight } from 'lucide-react';
import { MethodBadge } from '../common/StatusBadge.js';
import type { SwaggerEndpointSpec } from './swagger-presets.js';
import { SwaggerTryItOut } from './SwaggerTryItOut.js';

interface SwaggerEndpointAccordionProps {
  endpoint: SwaggerEndpointSpec;
  expanded: boolean;
  onToggle: () => void;
}

export function SwaggerEndpointAccordion({
  endpoint,
  expanded,
  onToggle,
}: SwaggerEndpointAccordionProps) {
  return (
    <div className="aws-panel overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 bg-[#fafafa] px-3 py-2.5 text-left hover:bg-[#f2f3f3]"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <MethodBadge method={endpoint.badgeMethod} />
          <span className="font-mono text-[13px] font-bold text-[#16191f]">{endpoint.path}</span>
          <span className="truncate text-[12px] text-[#545b64]">{endpoint.summary}</span>
        </div>
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-[#545b64]" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-[#545b64]" />
        )}
      </button>
      {expanded && <SwaggerTryItOut endpoint={endpoint} />}
    </div>
  );
}
