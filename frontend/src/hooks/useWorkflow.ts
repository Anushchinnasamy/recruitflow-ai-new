import { useMutation, useQueryClient } from '@tanstack/react-query'
import { workflowApi } from '@/lib/api'
import type { DecisionRequest } from '@/types'

export function useApproveMatch(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (matchId: string) => workflowApi.approve(matchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['matches', jobId] })
      queryClient.invalidateQueries({ queryKey: ['exceptions', jobId] })
      queryClient.invalidateQueries({ queryKey: ['job-audit', jobId] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['pipeline'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
      queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
      queryClient.invalidateQueries({ queryKey: ['hr-applications'] })
    },
  })
}

export function useRejectMatch(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ matchId, hrNotes }: { matchId: string; hrNotes?: string }) =>
      workflowApi.reject(matchId, { hrNotes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['matches', jobId] })
      queryClient.invalidateQueries({ queryKey: ['exceptions', jobId] })
      queryClient.invalidateQueries({ queryKey: ['job-audit', jobId] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['pipeline'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
      queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
      queryClient.invalidateQueries({ queryKey: ['hr-applications'] })
    },
  })
}

export function useRequestInfo(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ matchId, hrNotes }: { matchId: string; hrNotes: string }) =>
      workflowApi.requestInfo(matchId, { hrNotes } satisfies DecisionRequest),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['matches', jobId] })
      queryClient.invalidateQueries({ queryKey: ['job-audit', jobId] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['pipeline'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
      queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
      queryClient.invalidateQueries({ queryKey: ['hr-applications'] })
    },
  })
}
