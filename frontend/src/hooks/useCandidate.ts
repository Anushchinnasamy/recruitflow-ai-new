import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { candidateApi, careersApi, hrApplicationsApi } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import type { ApplicationStatus, ApplyRequest, UpdateCandidateProfileRequest } from '@/types'

/** Cross-persona invalidation: a candidate action shows up on HR screens and
 *  an HR status change shows up on the candidate's timeline (backend is the source of truth). */
function invalidateApplicationGraph(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of [
    ['candidate-applications'],
    ['hr-applications'],
    ['pipeline'],
    ['candidates'],
    ['notifications'],
    ['analytics'],
    ['matches'],
    ['exceptions'],
    ['candidate-invitations'],
    ['job-invitations'],
  ]) {
    queryClient.invalidateQueries({ queryKey: key })
  }
}

// ---- Public careers -----------------------------------------------------------

export function useCareersJobs(q = '', location = '') {
  return useQuery({
    queryKey: ['careers-jobs', q, location],
    queryFn: () => careersApi.list(q, location),
  })
}

export function useCareersJob(jobId: string | undefined) {
  return useQuery({
    queryKey: ['careers-job', jobId],
    queryFn: () => careersApi.get(jobId!),
    enabled: !!jobId,
    retry: false,
  })
}

// ---- Candidate ----------------------------------------------------------------

export function useCandidateProfile(enabled = true) {
  const email = useAuthStore((s) => s.email)
  return useQuery({
    queryKey: ['candidate-profile', email],
    queryFn: candidateApi.profile,
    enabled,
  })
}

export function useUpdateCandidateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateCandidateProfileRequest) => candidateApi.updateProfile(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['candidate-profile'] })
      queryClient.invalidateQueries({ queryKey: ['candidates'] })
      queryClient.invalidateQueries({ queryKey: ['pipeline'] })
    },
  })
}

export function useUploadResume() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => candidateApi.uploadResume(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['candidate-profile'] })
      queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
    },
  })
}

export function useDeleteResume() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => candidateApi.deleteResume(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['candidate-profile'] })
      queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
    },
  })
}

export function useCandidateApplications(enabled = true) {
  const email = useAuthStore((s) => s.email)
  return useQuery({
    queryKey: ['candidate-applications', email],
    queryFn: candidateApi.applications,
    enabled,
    refetchInterval: enabled ? 30_000 : false,
  })
}

export function useApply() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ApplyRequest) => candidateApi.apply(body),
    onSuccess: () => invalidateApplicationGraph(queryClient),
  })
}

export function useWithdrawApplication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => candidateApi.withdraw(id),
    onSuccess: () => invalidateApplicationGraph(queryClient),
  })
}

// ---- HR applications ------------------------------------------------------------

export function useHrApplications(jobId?: string) {
  return useQuery({
    queryKey: ['hr-applications', jobId ?? 'all'],
    queryFn: () => hrApplicationsApi.list(jobId),
    refetchInterval: 30_000,
  })
}

export function useUpdateApplicationStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: ApplicationStatus; note?: string }) =>
      hrApplicationsApi.updateStatus(id, status, note),
    onSuccess: () => invalidateApplicationGraph(queryClient),
  })
}
