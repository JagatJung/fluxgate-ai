import { useMutation } from '@tanstack/react-query';
import type { BurstComparisonResult } from '@fluxgate/shared';
import { triggerBurstCompare } from '../../api/gateway-controls.api.js';

export function useBurstSimulator() {
  const mutation = useMutation<BurstComparisonResult, Error, { burstLimit: number }>({
    mutationFn: ({ burstLimit }) =>
      triggerBurstCompare({ totalRequests: 50, rpsLimit: 10, burstLimit }),
  });

  return {
    data: mutation.data ?? null,
    isRunning: mutation.isPending,
    error: mutation.error?.message ?? null,
    fire50Burst: (burstLimit: number) => mutation.mutate({ burstLimit }),
  };
}
