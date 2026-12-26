import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { matchingApi, workflowApi } from '@/lib/api'
import type { JobStatus } from '@/types'

/**
 * Relevant during PROCESSING (the blocking deficit gate - matches can still be empty)
 * and READY (the advisory weak-shortlist offer, added after the blocking case - see
 * RankingService.maybeOfferExternalSourcing). Only polls while PROCESSING: a blocking
 * row can resolve on its own (new candidate, or the 2-minute timeout), so the banner
 * needs to catch that without a manual refresh. An advisory row on a READY job never
 * resolves except by HR's own action here, so a single fetch on load is enough -
 * polling it would just be wasted chatter.
 */
export function useAwaitingEnrichment(jobId: string | undefined, status: JobStatus | undefined) {
  const relevant = status === 'PROCESSING' || status === 'READY'
  return useQuery({
    queryKey: ['awaiting-enrichment', jobId],
    queryFn: () => matchingApi.awaitingEnrichment(jobId!),
    enabled: !!jobId && relevant,
    refetchInterval: status === 'PROCESSING' ? 4000 : false,
  })
}

export function useApproveEnrichment(jobId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => workflowApi.approveEnrichment(jobId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['awaiting-enrichment', jobId] })
      queryClient.invalidateQueries({ queryKey: ['job-audit', jobId] })
    },
  })
}

export function useDeclineEnrichment(jobId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => workflowApi.declineEnrichment(jobId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['awaiting-enrichment', jobId] })
      queryClient.invalidateQueries({ queryKey: ['matches', jobId] })
      queryClient.invalidateQueries({ queryKey: ['job', jobId] })
      queryClient.invalidateQueries({ queryKey: ['job-audit', jobId] })
    },
  })
}
