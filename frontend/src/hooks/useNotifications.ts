import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notificationsApi } from '@/lib/api'

/** No WebSocket in the backend - a gentle poll is the honest "live" feel. */
export function useNotifications(jobId?: string, live = true) {
  return useQuery({
    queryKey: ['notifications', jobId ?? 'all'],
    queryFn: () => notificationsApi.list(jobId),
    refetchInterval: live ? 15000 : false,
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}
