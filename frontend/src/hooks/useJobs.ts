import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { jobsApi } from '@/lib/api'
import type { CreateJobRequest, UpdateJobRequest } from '@/types'

/**
 * Same reasoning as useJob - poll while any job on this page is still ranking, so a
 * status badge on the dashboard doesn't get stuck on "Processing" after the fact.
 *
 * size defaults to 100, not the API's own default of 20: the dashboard has no
 * pagination UI, and its search/status-filter box (DashboardPage) filters client-side
 * over whatever's loaded - a 20-row page silently hid jobs from both browsing and
 * search once the total passed 20. 100 covers this project's realistic job volume in
 * one request; a real multi-thousand-job deployment would need server-side search
 * instead, out of scope for this pass.
 */
export function useJobs(page = 0, size = 100) {
  return useQuery({
    queryKey: ['jobs', page, size],
    queryFn: () => jobsApi.list(page, size),
    refetchInterval: (query) => {
      const anyProcessing = query.state.data?.content.some((j) => j.status === 'PROCESSING') ?? false
      return anyProcessing ? 4000 : false
    },
  })
}

/**
 * Job Service flips status PROCESSING -> READY asynchronously, reacting to its own
 * consumed matching.completed event (see CONVENTIONS.md Phase 5) - a moment after
 * Matching Service actually finishes ranking, not the same instant. Without polling
 * here, the header badge could keep showing "Processing" indefinitely after the
 * shortlist (driven by useMatches, which does poll) already has real results.
 */
export function useJob(jobId: string | undefined) {
  return useQuery({
    queryKey: ['job', jobId],
    queryFn: () => jobsApi.get(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => (query.state.data?.status === 'PROCESSING' ? 3000 : false),
  })
}

export function useCreateJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateJobRequest) => jobsApi.create(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })
}

export function useJobAudit(jobId: string | undefined) {
  return useQuery({
    queryKey: ['job-audit', jobId],
    queryFn: () => jobsApi.audit(jobId!),
    enabled: !!jobId,
  })
}

/** Manual unstick action for a job stuck PROCESSING or FAILED - see job-service's JobService.retryRanking. */
export function useRetryRanking(jobId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => jobsApi.retryRanking(jobId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['job', jobId] })
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['matches', jobId] })
      queryClient.invalidateQueries({ queryKey: ['awaiting-enrichment', jobId] })
    },
  })
}

export function useUpdateJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateJobRequest }) => jobsApi.update(id, body),
    onSuccess: (_d, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['job', id] })
      queryClient.invalidateQueries({ queryKey: ['matches', id] })
      queryClient.invalidateQueries({ queryKey: ['pipeline'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })
}

export function useDeleteJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => jobsApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['pipeline'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })
}
