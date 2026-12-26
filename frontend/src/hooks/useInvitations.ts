import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { invitationsApi } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import type { CandidateInvitation } from '@/types'

/** Invitations the candidate can still act on (not applied/declined/expired). */
export function isActionableInvitation(inv: CandidateInvitation): boolean {
  return inv.status === 'INVITED' || inv.status === 'VIEWED'
}

/** Unseen invitations — the notification-badge count. */
export function unseenInvitationCount(invitations: CandidateInvitation[] | undefined): number {
  return (invitations ?? []).filter((i) => i.status === 'INVITED').length
}

export function useCandidateInvitations(enabled = true) {
  const email = useAuthStore((s) => s.email)
  const role = useAuthStore((s) => s.role)
  return useQuery({
    queryKey: ['candidate-invitations', email],
    queryFn: invitationsApi.candidateList,
    enabled: enabled && role === 'CANDIDATE',
    refetchInterval: enabled ? 30_000 : false,
    retry: false,
  })
}

function invalidateInvitationGraph(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of [['candidate-invitations'], ['job-invitations'], ['notifications'], ['candidate-applications'], ['hr-applications'], ['pipeline']]) {
    queryClient.invalidateQueries({ queryKey: key })
  }
}

export function useMarkInvitationViewed() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => invitationsApi.markViewed(id),
    onSuccess: () => invalidateInvitationGraph(queryClient),
  })
}

export function useDeclineInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => invitationsApi.decline(id),
    onSuccess: () => invalidateInvitationGraph(queryClient),
  })
}

/** HR conversion stats + rows for one job: GET /jobs/{id}/invitations */
export function useJobInvitations(jobId: string | undefined) {
  return useQuery({
    queryKey: ['job-invitations', jobId],
    queryFn: () => invitationsApi.forJob(jobId!),
    enabled: !!jobId,
    refetchInterval: 30_000,
    retry: false,
  })
}
