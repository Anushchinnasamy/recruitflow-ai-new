import { Eye, Mail, MailCheck, Percent, Send, TimerOff, UserCheck, UserX } from 'lucide-react'
import { useJobInvitations } from '@/hooks/useInvitations'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiErrorMessage } from '@/lib/api'
import { formatRelativeTime, titleCase } from '@/lib/utils'
import type { HrJobInvitation } from '@/types'

const STATUS_VARIANT: Record<string, 'info' | 'violet' | 'success' | 'danger' | 'neutral' | 'warn'> = {
  INVITED: 'info',
  VIEWED: 'violet',
  APPLIED: 'success',
  DECLINED: 'danger',
  EXPIRED: 'neutral',
}

function conversionLabel(rate: number): string {
  // Backend may send 0-1 or 0-100; normalise either way.
  const pct = rate <= 1 ? rate * 100 : rate
  return `${Math.round(pct * 10) / 10}%`
}

function InvitationRow({ inv }: { inv: HrJobInvitation }) {
  return (
    <article className="flex flex-wrap items-center gap-3.5 rounded-card border border-border bg-base-elevated p-4 shadow-soft sm:p-5">
      <Avatar name={inv.candidateName} size={42} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-ink">{inv.candidateName}</p>
          <Badge variant={STATUS_VARIANT[inv.status] ?? 'neutral'}>{titleCase(String(inv.status))}</Badge>
          <Badge variant={inv.score >= 70 ? 'success' : inv.score >= 50 ? 'warn' : 'neutral'}>
            AI match {inv.score}
          </Badge>
        </div>
        <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-faint">
          <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" /> {inv.email}</span>
          {inv.createdAt && <span>Invited {formatRelativeTime(inv.createdAt)}</span>}
          {inv.expiresAt && <span>Expires {formatRelativeTime(inv.expiresAt)}</span>}
        </p>
        {inv.reasoning && <p className="mt-1.5 line-clamp-2 text-sm text-ink-secondary">{inv.reasoning}</p>}
      </div>
    </article>
  )
}

/** HR: invitation funnel for one job — GET /jobs/{id}/invitations */
export function JobInvitationsSection({ jobId }: { jobId: string }) {
  const { data, isLoading, isError, error, refetch } = useJobInvitations(jobId)

  if (isLoading) {
    return (
      <div className="space-y-3" aria-label="Loading invitations">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-card" />)}
        </div>
        <Skeleton className="h-28 rounded-card" />
      </div>
    )
  }
  if (isError || !data) {
    return (
      <EmptyState
        icon={Mail}
        title="Invitations could not be loaded"
        description={apiErrorMessage(error)}
        action={<Button size="sm" onClick={() => refetch()}>Try again</Button>}
      />
    )
  }

  const stats = [
    { icon: Send, label: 'Invited', value: data.invited },
    { icon: Eye, label: 'Viewed', value: data.viewed },
    { icon: UserCheck, label: 'Applied', value: data.applied },
    { icon: UserX, label: 'Declined', value: data.declined },
    { icon: TimerOff, label: 'Expired', value: data.expired },
    { icon: Percent, label: 'Conversion', value: conversionLabel(data.conversionRate) },
  ]

  return (
    <div>
      <p className="mb-4 max-w-2xl text-sm text-ink-secondary">
        AI-suggested candidates invited to apply for this role. Conversion is invited candidates who went on
        to submit a real application.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(({ icon: Icon, label, value }) => (
          <div key={label} className="rounded-card border border-border bg-base-elevated p-4 shadow-soft">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500/12 text-accent-500">
              <Icon className="h-4 w-4" />
            </span>
            <p className="mt-2.5 font-display text-2xl font-semibold text-ink">{value}</p>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-tertiary">{label}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {data.invitations.length === 0 ? (
          <EmptyState
            icon={MailCheck}
            title="No invitations sent yet"
            description="When AI-suggested talent is invited to apply for this role, their status and conversion will show up here."
          />
        ) : (
          data.invitations.map((inv) => <InvitationRow key={inv.id} inv={inv} />)
        )}
      </div>
    </div>
  )
}
