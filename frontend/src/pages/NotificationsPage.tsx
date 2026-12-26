import { useState } from 'react'
import { motion } from 'framer-motion'
import { Bell, BellRing, CheckCheck, FileText, Globe, Mail, MailWarning, PartyPopper, Send, Undo2 } from 'lucide-react'
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from '@/hooks/useNotifications'
import { NotificationStatusBadge } from '@/components/ui/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { cn, formatDateTime, formatRelativeTime, titleCase } from '@/lib/utils'

const TYPE_ICON = {
  SHORTLISTED: Send, REJECTED: MailWarning, INFO_REQUESTED: Mail,
  HR_SHORTLIST_READY: Bell, ENRICHMENT_APPROVAL_REQUESTED: Globe,
  APPLICATION_RECEIVED: FileText, APPLICATION_STATUS_CHANGED: Send, APPLICATION_WITHDRAWN: Undo2,
  JOB_INVITATION: PartyPopper, JOB_ALERT: BellRing,
} as const

export function NotificationsPage() {
  const { data, isLoading, dataUpdatedAt } = useNotifications()
  const markAll = useMarkAllNotificationsRead()
  const markOne = useMarkNotificationRead()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const items = (data?.content ?? []).filter((n) => !unreadOnly || !n.read)
  const unread = (data?.content ?? []).filter((n) => !n.read).length

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Notifications</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {data ? `${data.totalElements} logged · ${unread} unread` : 'Loading…'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2 rounded-full border border-border bg-base-elevated px-3 py-1.5 text-xs text-ink-tertiary">
            <span className="relative flex h-2 w-2">
              <span className="absolute h-full w-full animate-ping rounded-full bg-success/60" />
              <span className="relative h-2 w-2 rounded-full bg-success" />
            </span>
            Updated {dataUpdatedAt ? formatRelativeTime(new Date(dataUpdatedAt).toISOString()) : '…'}
          </span>
          <Button size="sm" variant={unreadOnly ? 'primary' : 'secondary'} onClick={() => setUnreadOnly((v) => !v)}>
            Unread only
          </Button>
          <Button size="sm" variant="secondary" disabled={unread === 0} loading={markAll.isPending}
            onClick={() => markAll.mutate(undefined, { onSuccess: () => toast.success('All caught up') })}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        </div>
      </div>

      {isLoading && <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-card" />)}</div>}
      {data && items.length === 0 && (
        <EmptyState icon={Bell} title={unreadOnly ? 'Nothing unread' : 'No notifications yet'}
          description={unreadOnly ? 'You are all caught up.' : 'They appear the moment matching completes or a decision is recorded.'} />
      )}

      <div className="space-y-2.5">
        {items.map((n, i) => {
          const Icon = TYPE_ICON[n.type] ?? Bell
          return (
            <motion.button
              key={n.id} type="button"
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3) }}
              onClick={() => !n.read && markOne.mutate(n.id)}
              className={cn(
                'flex w-full items-start gap-3.5 rounded-card border px-4 py-4 text-left transition-colors sm:items-center sm:px-5',
                n.read ? 'border-border bg-base-elevated' : 'border-accent-500/35 bg-accent-500/[0.06] hover:border-accent-500/60',
              )}
            >
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-base-raised">
                <Icon className={cn('h-4 w-4', n.read ? 'text-ink-tertiary' : 'text-accent-400')} />
                {!n.read && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent-500" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{n.title ?? titleCase(n.type)}</span>
                  <Badge variant="outline" className="max-w-full truncate">{n.recipientEmail}</Badge>
                </span>
                {n.message && <span className="mt-0.5 block text-sm text-ink-secondary">{n.message}</span>}
                <span className="mt-1 block text-xs text-ink-faint" title={formatDateTime(n.createdAt)}>
                  {formatRelativeTime(n.createdAt)}{n.attempts > 1 && ` · ${n.attempts} attempts`}{!n.read && ' · tap to mark read'}
                </span>
              </span>
              <span className="hidden shrink-0 sm:block"><NotificationStatusBadge status={n.status} /></span>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}
