import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { analyticsApi, pipelineApi } from '@/lib/api'
import type { PipelineStage } from '@/types'

export function usePipeline() {
  return useQuery({ queryKey: ['pipeline'], queryFn: pipelineApi.list })
}

export function useMovePipeline() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ entryId, stage }: { entryId: string; stage: PipelineStage }) => pipelineApi.move(entryId, stage),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pipeline'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
      queryClient.invalidateQueries({ queryKey: ['hr-applications'] })
    },
  })
}

export function useAnalytics() {
  return useQuery({ queryKey: ['analytics'], queryFn: analyticsApi.get })
}
