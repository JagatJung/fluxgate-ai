import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminChaosUpdate, ProviderCircuitSnapshot, ProviderName } from '@fluxgate/shared';
import { fetchProviders, updateProviderChaos } from '../../api/gateway-controls.api.js';
import { PanelSection } from '../common/PanelSection.js';
import { ProviderHealthTable } from './ProviderHealthTable.js';

export function ChaosPanel({ circuitOverrides }: { circuitOverrides: ReadonlyMap<ProviderName, ProviderCircuitSnapshot> }) {
  const qc = useQueryClient();
  const providersQuery = useQuery({ queryKey: ['admin-providers'], queryFn: fetchProviders, refetchInterval: 3000 });
  const chaosMutation = useMutation({
    mutationFn: (payload: AdminChaosUpdate) => updateProviderChaos(payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-providers'] }),
  });
  const resolved = (providersQuery.data?.providers ?? []).map((item) => circuitOverrides.get(item.provider) ?? item);

  return (
    <PanelSection title="Upstream Providers & Chaos Engineering" subtitle="Live circuit-breaker state table (CLOSED / OPEN / HALF-OPEN) with 1-click fault injection">
      {providersQuery.error && <p className="rounded-[2px] border border-[#d13212] bg-[#fdf3f1] px-3 py-2 font-mono text-[12px] text-[#d13212]">{providersQuery.error.message}</p>}
      <ProviderHealthTable providers={resolved} isUpdating={chaosMutation.isPending} onSetChaos={(provider, mode) => chaosMutation.mutate({ provider, mode })} />
    </PanelSection>
  );
}
