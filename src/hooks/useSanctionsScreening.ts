import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  screenEntity, 
  getEntityScreeningHistory, 
  markAsFalsePositive,
  getComplianceReport,
  batchScreenEntities
} from '@/services/sanctionsScreeningService';
import type { 
  ScreeningRequest, 
  ScreeningResponse, 
  ScreeningResult, 
  ComplianceReport,
  ScreeningConfig
} from '@/types/sanctions';
import { useToast } from './use-toast';

/**
 * Hook for screening a single entity
 */
export function useScreenEntity() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ request, config }: { request: ScreeningRequest; config?: ScreeningConfig }) => 
      screenEntity(request, config),
    onSuccess: (data: ScreeningResponse) => {
      // Invalidate screening history query
      queryClient.invalidateQueries({ 
        queryKey: ['screeningHistory', data.entityName] 
      });

      if (data.matchFound) {
        const severity = data.riskLevel === 'critical' || data.riskLevel === 'high' 
          ? 'destructive' 
          : 'default';
        
        toast({
          title: data.riskLevel === 'critical' 
            ? '⛔ Critical Sanctions Match' 
            : '⚠️ Potential Match Found',
          description: `${data.totalMatches} match(es) found for ${data.entityName}`,
          variant: severity as 'default' | 'destructive',
        });
      }
      // Suppress the "no matches found" notification - only show alerts for actual matches
    },
    onError: (error: Error) => {
      toast({
        title: 'Screening Failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

/**
 * Hook for batch screening multiple entities
 */
export function useBatchScreenEntities() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState({ current: 0, total: 0 });

  const mutation = useMutation({
    mutationFn: async ({ requests, config }: { requests: ScreeningRequest[]; config?: ScreeningConfig }) => {
      setProgress({ current: 0, total: requests.length });
      const results = await batchScreenEntities(requests, config);
      setProgress({ current: requests.length, total: requests.length });
      return results;
    },
    onSuccess: (data: ScreeningResponse[]) => {
      queryClient.invalidateQueries({ queryKey: ['screeningHistory'] });
      
      const matchesFound = data.filter(r => r.matchFound).length;
      const critical = data.filter(r => r.riskLevel === 'critical').length;
      
      toast({
        title: 'Batch Screening Complete',
        description: `${data.length} entities screened. ${matchesFound} matches found${critical > 0 ? ` (${critical} critical)` : ''}.`,
        variant: critical > 0 ? 'destructive' : 'default',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Batch Screening Failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  return {
    ...mutation,
    progress,
  };
}

/**
 * Hook for fetching screening history
 */
export function useScreeningHistory(entityId: string, entityType: 'supplier' | 'client') {
  return useQuery<ScreeningResult[], Error>({
    queryKey: ['screeningHistory', entityId, entityType],
    queryFn: () => getEntityScreeningHistory(entityId, entityType),
    enabled: !!entityId,
  });
}

/**
 * Hook for marking results as false positive
 */
export function useMarkAsFalsePositive() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ screeningId, notes }: { screeningId: string; notes?: string }) =>
      markAsFalsePositive(screeningId, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['screeningHistory'] });
      toast({
        title: 'Updated',
        description: 'Screening result marked as false positive',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Update Failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

/**
 * Hook for compliance reporting
 */
export function useComplianceReport(startDate: string, endDate: string) {
  return useQuery<ComplianceReport, Error>({
    queryKey: ['complianceReport', startDate, endDate],
    queryFn: () => getComplianceReport(startDate, endDate),
    enabled: !!startDate && !!endDate,
  });
}

/**
 * Hook for auto-screening on supplier/client creation
 */
export function useAutoScreen(enabled: boolean = true) {
  const screenMutation = useScreenEntity();

  const autoScreen = async (
    entityId: string,
    entityType: 'supplier' | 'client',
    entityName: string,
    country?: string
  ) => {
    if (!enabled) return null;

    return screenMutation.mutateAsync({
      request: {
        entityId,
        entityType,
        entityName,
        country,
      },
    });
  };

  return {
    autoScreen,
    isScreening: screenMutation.isPending,
    screeningResult: screenMutation.data,
  };
}
