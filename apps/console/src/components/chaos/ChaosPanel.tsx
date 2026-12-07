import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminChaosUpdate, ProviderCircuitSnapshot, ProviderName } from '@fluxgate/shared';
import { fetchProviders, updateProviderChaos } from '../../api/gateway-controls.api.js';
import { PanelSection } from '../common/PanelSection.js';
import { ProviderHealthCard } from './ProviderHealthCard.js';

export function ChaosPanel({ circuitOverrides }: { circuitOverrides: ReadonlyMap<ProviderName, ProviderCircuitSnapshot> }) {
  const queryClient = useQueryClient();
  const providersQuery = useQuery({ queryKey: ['admin-providers'], queryFn: fetchProviders, refetchInterval: 3000 });
  const chaosMutation = useMutation({
    mutationFn: (payload: AdminChaosUpdate) => updateProviderChaos(payload),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-providers'] }),
  });

  return (
    <PanelSection title="Provider Health & Chaos Controls" subtitle="Live circuit states (CLOSED / OPEN / HALF-OPEN) with 1-click fault injection">
      {providersQuery.error && <p className="font-mono text-xs text-rose-400">{providersQuery.error.message}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {(providersQuery.data?.providers ?? []).map((item) => (
          <ProviderHealthCard
            key={item.provider}
            snapshot={circuitOverrides.get(item.provider) ?? item}
            isUpdating={chaosMutation.isPending}
            onSetChaos={(mode) => chaosMutation.mutate({ provider: item.provider, mode })}
          />
        ))}
      </div>
    </PanelSection>
  );
}
