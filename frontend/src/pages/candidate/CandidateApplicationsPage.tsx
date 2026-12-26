import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle, ChevronDown, FileText, MessageCircle, Phone, Search, Undo2, Wallet,
} from 'lucide-react'
import { useCandidateApplications, useWithdrawApplication } from '@/hooks/useCandidate'
import {
  ApplicationProgress, ApplicationStatusBadge, ApplicationTimeline, ApplicationViewedBadge,
} from '@/components/candidate/ApplicationBits'
import { MessageDialog, UnreadBadge } from '@/components/messages/MessageThread'
import { STATUS_META, isActiveStatus } from '@/components/candidate/utils'
import { RiaAiLabel } from '@/components/ai/Ria'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { ScoreRing } from '@/components/ui/ScoreRing'
import { Skeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import { clearDraft } from '@/lib/applicationDrafts'
import { useAuthStore } from '@/store/auth'
import { cn, formatDateTime, formatRelativeTime } from '@/lib/utils'
import type { Application } from '@/types'

type Filter = 'all' | 'active' | 'interview' | 'closed'

const FILTERS: Array<[Filter, string]> = [
  ['all', 'All'],
  ['active', 'In progress'],
  ['interview', 'Interview & offer'],
  ['closed', 'Closed'],
]

function matchesFilter(app: Application, filter: Filter): boolean {
  if (filter === 'all') return true
  if (filter === 'active') return isActiveStatus(app.status)
  if (filter === 'interview') return ['INTERVIEW', 'OFFER', 'HIRED'].includes(app.status)
  return ['REJECTED', 'WITHDRAWN', 'HIRED'].includes(app.status)
}

export function CandidateApplicationsPage() {
  const { data: applications, isLoading, isError, error, refetch } = useCandidateApplications()
  const withdraw = useWithdrawApplication()
  const userKey = useAuthStore((s) => s.email ?? s.userId)
  const [filter, setFilter] = useState<Filter>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [withdrawing, setWithdrawing] = useState<Application | null>(null)
  const [messaging, setMessaging] = useState<Application | null>(null)

  const apps = useMemo(() => applications ?? [], [applications])
  const visible = useMemo(() => apps.filter((a) => matchesFilter(a, filter)), [apps, filter])
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map(([f]) => [f, apps.filter((a) => matchesFilter(a, f)).length])),
    [apps],
  )

  const confirmWithdraw = () => {
    if (!withdrawing) return
    withdraw.mutate(withdrawing.id, {
      onSuccess: () => {
        clearDraft(userKey, withdrawing.jobId)
        toast.success('Application withdrawn', { description: `${withdrawing.jobTitle} — you can re-apply while the role is open.` })
        setWithdrawing(null)
      },
      onError: (e) => toast.error(apiErrorMessage(e, 'Could not withdraw this application')),
    })
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">My applications</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {applications
              ? `${apps.length} total · ${counts.active} in progress · every HR update lands here`
              : 'Loading your applications…'}
          </p>
        </div>
        <Link to="/candidate/jobs">
          <Button>
            <Search className="h-4 w-4" /> Find more roles
          </Button>
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-1.5" role="group" aria-label="Filter applications">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
              filter === value
                ? 'border-accent-500/30 bg-accent-500/12 text-accent-700'
                : 'border-border-strong text-ink-secondary hover:text-ink',
            )}
          >
            {label} <span className="opacity-70">({counts[value] ?? 0})</span>
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {isLoading &&
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-card" />)}

        {isError && (
          <EmptyState
            icon={FileText}
            title="Applications could not be loaded"
            description={apiErrorMessage(error)}
            action={<Button size="sm" onClick={() => refetch()}>Try again</Button>}
          />
        )}

        {applications && apps.length === 0 && (
          <EmptyState
            icon={FileText}
            title="No applications yet"
            description="When you apply, the full journey — screening, shortlist, interview, offer — shows up here."
            action={
              <Link to="/candidate/jobs">
                <Button size="sm">Browse open roles</Button>
              </Link>
            }
          />
        )}

        {applications && apps.length > 0 && visible.length === 0 && (
          <EmptyState
            icon={Search}
            title="Nothing in this filter"
            description="Try another filter to see the rest of your applications."
            action={
              <Button size="sm" variant="secondary" onClick={() => setFilter('all')}>
                Show all
              </Button>
            }
          />
        )}

        {visible.map((app, i) => {
          const expanded = expandedId === app.id
          const canWithdraw = isActiveStatus(app.status)
          return (
            <motion.article
              key={app.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.05, 0.3), duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden rounded-card border border-border bg-base-elevated shadow-soft"
            >
              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start gap-4">
                  {app.matchScore != null && <ScoreRing score={app.matchScore} size={58} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/careers/${app.jobId}`} className="font-display text-xl font-medium text-ink hover:text-accent-600">
                        {app.jobTitle}
                      </Link>
                      <ApplicationStatusBadge status={app.status} />
                      <ApplicationViewedBadge application={app} />
                      <UnreadBadge count={app.unreadMessageCount} />
                    </div>
                    <p className="mt-1 text-xs text-ink-faint">
                      Applied {formatDateTime(app.appliedAt)} · updated {formatRelativeTime(app.updatedAt)}
                      {app.resumeFileName ? ` · ${app.resumeFileName}` : ''}
                    </p>
                    <p className="mt-2 text-sm text-ink-secondary">{STATUS_META[app.status].blurb}</p>
                  </div>
                </div>

                <div className="mt-5">
                  <ApplicationProgress status={app.status} />
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setExpandedId(expanded ? null : app.id)}
                    aria-expanded={expanded}
                  >
                    {expanded ? 'Hide details' : 'Timeline & AI summary'}
                    <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setMessaging(app)}>
                    <MessageCircle className="h-4 w-4" /> Messages
                    <UnreadBadge count={app.unreadMessageCount} />
                  </Button>
                  <Link to={`/careers/${app.jobId}`}>
                    <Button variant="ghost" size="sm">View role</Button>
                  </Link>
                  {app.status === 'WITHDRAWN' && (
                    <Link to={`/careers/${app.jobId}`} className="ml-auto">
                      <Button size="sm">Re-apply</Button>
                    </Link>
                  )}
                  {canWithdraw && (
                    <Button variant="danger" size="sm" className="ml-auto" onClick={() => setWithdrawing(app)}>
                      <Undo2 className="h-4 w-4" /> Withdraw
                    </Button>
                  )}
                </div>
              </div>

              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden border-t border-border bg-base-deep/40"
                  >
                    <div className="grid gap-7 p-5 sm:p-6 lg:grid-cols-2">
                      <div>
                        <h3 className="mb-4 text-xs font-semibold uppercase tracking-wide text-ink-tertiary">Timeline</h3>
                        <ApplicationTimeline application={app} />
                      </div>
                      <div className="space-y-5">
                        {(app.reasoning || app.concerns.length > 0) && (
                          <div className="rounded-card border border-border bg-base-raised p-4">
                            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-700">
                              <RiaAiLabel>Match score & reasoning</RiaAiLabel>
                              <span className="font-normal normal-case text-ink-faint">
                                {app.aiProvider === 'LOCAL_FALLBACK' || !app.aiProvider ? '· Match score & reasoning' : '· Gemini-powered'}
                              </span>
                            </p>
                            {app.reasoning && <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{app.reasoning}</p>}
                            {app.concerns.length > 0 && (
                              <ul className="mt-3 space-y-1.5">
                                {app.concerns.map((concern) => (
                                  <li key={concern} className="flex items-start gap-1.5 text-xs text-warn">
                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {concern}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                        <dl className="grid grid-cols-2 gap-3 text-sm">
                          {([
                            ['Notice period', app.noticePeriod],
                            ['Current CTC', app.currentCtc],
                            ['Expected CTC', app.expectedCtc],
                            ['Phone', app.phone],
                          ] as Array<[string, string | null]>).map(([label, value]) => (
                            <div key={label} className="rounded-xl border border-border bg-base-raised px-3.5 py-2.5">
                              <dt className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-ink-faint">
                                {label === 'Phone' ? <Phone className="h-3 w-3" /> : label.includes('CTC') ? <Wallet className="h-3 w-3" /> : null}
                                {label}
                              </dt>
                              <dd className="mt-0.5 truncate font-medium text-ink">{value ?? '—'}</dd>
                            </div>
                          ))}
                        </dl>
                        {app.coverLetter && (
                          <div>
                            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">Your cover letter</h4>
                            <p className="mt-2 whitespace-pre-wrap rounded-card border border-border bg-base-raised p-4 text-sm leading-relaxed text-ink-secondary">
                              {app.coverLetter}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.article>
          )
        })}
      </div>

      {messaging && (
        <MessageDialog
          open
          onOpenChange={(open) => !open && setMessaging(null)}
          applicationId={messaging.id}
          title={`Messages · ${messaging.jobTitle}`}
          description="Reply to the recruiting team here — including any info they requested."
          otherPartyLabel="the recruiting team"
        />
      )}

      <Dialog open={!!withdrawing} onOpenChange={(open) => !open && setWithdrawing(null)}>
        <DialogContent
          open={!!withdrawing}
          size="sm"
          title="Withdraw this application?"
          description={
            withdrawing
              ? `Your application for ${withdrawing.jobTitle} will be marked withdrawn and the recruiting team notified. You can re-apply while the role stays open.`
              : undefined
          }
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setWithdrawing(null)} disabled={withdraw.isPending}>
                Keep application
              </Button>
              <Button variant="danger" onClick={confirmWithdraw} loading={withdraw.isPending}>
                {!withdraw.isPending && 'Yes, withdraw'}
                {withdraw.isPending && 'Withdrawing…'}
              </Button>
            </div>
          }
        >
          <p className="text-sm leading-relaxed text-ink-secondary">
            This cannot be undone from the recruiting team's side — but nothing stops you applying again later.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  )
}
