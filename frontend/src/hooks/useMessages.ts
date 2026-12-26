import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { applicationsApi, messagesApi } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import type { SendMessageRequest } from '@/types'

/** Global unread message count for the signed-in HR user or candidate (icon badge). */
export function useUnreadMessageCount() {
  const email = useAuthStore((s) => s.email)
  return useQuery({
    queryKey: ['messages-unread-count', email],
    queryFn: messagesApi.unreadCount,
    enabled: !!email,
    refetchInterval: 20_000,
    retry: false,
  })
}

export function useApplicationDetail(applicationId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['application-detail', applicationId],
    queryFn: () => applicationsApi.get(applicationId!),
    enabled: enabled && !!applicationId,
    retry: false,
  })
}

/**
 * HR opened an application: POST /applications/{id}/viewed once per mount of
 * the open detail/thread, so the candidate's timeline shows "Application viewed".
 * Failures are silent — viewing must never block reading the application.
 */
export function useMarkApplicationViewed(applicationId: string | null, active: boolean) {
  const queryClient = useQueryClient()
  const sentFor = useRef<string | null>(null)
  useEffect(() => {
    if (!active || !applicationId || sentFor.current === applicationId) return
    sentFor.current = applicationId
    applicationsApi
      .markViewed(applicationId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['hr-applications'] })
        queryClient.invalidateQueries({ queryKey: ['application-detail', applicationId] })
      })
      .catch(() => {
        sentFor.current = null // allow a retry next time it is opened
      })
  }, [active, applicationId, queryClient])
}

export function useApplicationMessages(applicationId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['application-messages', applicationId],
    queryFn: () => applicationsApi.messages(applicationId!),
    enabled: enabled && !!applicationId,
    refetchInterval: enabled ? 15_000 : false,
    retry: false,
  })
}

export function useSendApplicationMessage(applicationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: SendMessageRequest) => applicationsApi.sendMessage(applicationId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['application-messages', applicationId] })
      queryClient.invalidateQueries({ queryKey: ['messages-unread-count'] })
      queryClient.invalidateQueries({ queryKey: ['hr-applications'] })
      queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
    },
  })
}

export function useMarkMessagesRead(applicationId: string | null, active: boolean) {
  const queryClient = useQueryClient()
  const doneFor = useRef<string | null>(null)
  useEffect(() => {
    if (!active || !applicationId || doneFor.current === applicationId) return
    doneFor.current = applicationId
    applicationsApi
      .markMessagesRead(applicationId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['messages-unread-count'] })
        queryClient.invalidateQueries({ queryKey: ['hr-applications'] })
        queryClient.invalidateQueries({ queryKey: ['candidate-applications'] })
      })
      .catch(() => {
        doneFor.current = null
      })
  }, [active, applicationId, queryClient])
}
