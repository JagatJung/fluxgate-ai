import { useState } from 'react';
import { SWAGGER_ENDPOINTS } from './swagger-presets.js';
import { SwaggerEndpointAccordion } from './SwaggerEndpointAccordion.js';

export function SwaggerPanel() {
  const [expandedId, setExpandedId] = useState<string | null>('chat-completions');

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-[14px] font-bold text-[#16191f]">OpenAPI Interactive Sandbox</h2>
        <p className="text-[12px] text-[#545b64]">
          Execute live requests against the FluxGate gateway and inspect GCRA rate-limit and semantic-cache headers.
        </p>
      </div>
      <div className="space-y-2.5">
        {SWAGGER_ENDPOINTS.map((ep) => (
          <SwaggerEndpointAccordion
            key={ep.id}
            endpoint={ep}
            expanded={expandedId === ep.id}
            onToggle={() => setExpandedId((cur) => (cur === ep.id ? null : ep.id))}
          />
        ))}
      </div>
    </section>
  );
}
