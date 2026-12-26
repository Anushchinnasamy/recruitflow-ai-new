import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown, Eye, FileText, Inbox, Mail, MessageCircle, MessageSquareWarning, Phone, Search, Sparkles } from 'lucide-react'
import { useHrApplications, useUpdateApplicationStatus } from '@/hooks/useCandidate'
import { useJobs } from '@/hooks/useJobs'
import { ApplicationStatusBadge, ApplicationViewedBadge } from '@/components/candidate/ApplicationBits'
import { ApplicationDetail } from '@/components/hr/ApplicationDetail'
import { MessageDialog, UnreadBadge } from '@/components/messages/MessageThread'
import { useMarkApplicationViewed } from '@/hooks/useMessages'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import { cn, formatRelativeTime, titleCase } from '@/lib/utils'
import type { Application, ApplicationStatus } from '@/types'

const HR_STATUSES: ApplicationStatus[] = [
  'APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED',
]

function ApplicationRow({ app, index }: { app: Application; index: number }) {
  const update = useUpdateApplicationStatus()
  const [status, setStatus] = useState<ApplicationStatus>(app.status)
  const [note, setNote] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [thread, setThread] = useState<null | 'MESSAGE' | 'INFO_REQUEST'>(null)
  // Opening the detail or the thread counts as HR viewing the application.
  useMarkApplicationViewed(app.id, expanded || thread !== null)
  const changed = status !== app.status || note.trim() !== ''
  useEffect(() => setStatus(app.status), [app.status])

  const save = () => {
    update.mutate(
      { id: app.id, status, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`${app.candidateName} → ${titleCase(status)}`, {
            description: 'The candidate sees this on their application timeline.',
          })
          setNote('')
        },
        onError: (e) => toast.error(apiErrorMessage(e, 'Could not update this application')),
      },
    )
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.3), duration: 0.35 }}
      className="rounded-card border border-border bg-base-elevated p-4 shadow-soft sm:p-5"
    >
      <div className="flex flex-wrap items-start gap-3.5">
        <Avatar name={app.candidateName} size={42} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-ink">{app.candidateName}</p>
            <ApplicationStatusBadge status={app.status} />
            <ApplicationViewedBadge application={app} />
            {app.matchScore != null && (
              <Badge variant={app.matchScore >= 70 ? 'success' : app.matchScore >= 50 ? 'warn' : 'neutral'}>
                <Sparkles className="h-3 w-3" /> AI match {app.matchScore}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-ink-secondary">
            {app.jobTitle} · applied {formatRelativeTime(app.appliedAt)}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-faint">
            <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" /> {app.candidateEmail}</span>
            {app.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {app.phone}</span>}
            {app.resumeFileName && <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" /> {app.resumeFileName}</span>}
            {app.noticePeriod && <span>Notice: {app.noticePeriod}</span>}
            {app.expectedCtc && <span>Expected: {app.expectedCtc}</span>}
            {app.currentCtc && <span>Current: {app.currentCtc}</span>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            onClick={() => setThread('MESSAGE')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-accent-500/50 hover:text-accent-600"
            aria-label={`Message ${app.candidateName}`}
          >
            <MessageCircle className="h-3.5 w-3.5" /> Messages
            <UnreadBadge count={app.unreadMessageCount} />
          </button>
          <button
            onClick={() => setThread('INFO_REQUEST')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-accent-500/50 hover:text-accent-600"
            aria-label={`Request info from ${app.candidateName}`}
          >
            <MessageSquareWarning className="h-3.5 w-3.5" /> Request info
          </button>
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-tertiary transition-colors hover:bg-base-raised hover:text-ink"
        >
          <Eye className="h-3.5 w-3.5" /> {expanded ? 'Hide' : 'Open'} application <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')} />
        </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 border-t border-border pt-4">
          <ApplicationDetail app={app} />
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
          aria-label={`Status for ${app.candidateName}`}
          className="h-10 rounded-lg border border-border-strong bg-base-raised px-3 text-sm text-ink transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/25 sm:w-48"
        >
          {app.status === 'WITHDRAWN' && <option value="WITHDRAWN">Withdrawn (by candidate)</option>}
          {HR_STATUSES.map((s) => (
            <option key={s} value={s}>{titleCase(s)}</option>
          ))}
        </select>
        <Input
          className="h-10 flex-1"
          placeholder="Note for the candidate timeline (optional) — e.g. Interview on Friday, 11 AM"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-label={`Note for ${app.candidateName}`}
        />
        <Button onClick={save} loading={update.isPending} disabled={!changed || app.status === 'WITHDRAWN'}>
          {!update.isPending && 'Update status'}
          {update.isPending && 'Updating…'}
        </Button>
      </div>
      <MessageDialog
        open={thread !== null}
        onOpenChange={(open) => !open && setThread(null)}
        applicationId={app.id}
        title={thread === 'INFO_REQUEST' ? `Request info from ${app.candidateName}` : `Messages · ${app.candidateName}`}
        description={`${app.jobTitle} — replies land in this thread and on the candidate's applications page.`}
        otherPartyLabel={app.candidateName}
        kind={thread ?? 'MESSAGE'}
      />
    </motion.article>
  )
}

/** HR view of portal applications — status updates sync to pipeline + candidate timeline. */
export function HrApplicationsSection({ fixedJobId, embedded = false }: { fixedJobId?: string; embedded?: boolean } = {}) {
  const [selectedJobId, setJobId] = useState('')
  const jobId = fixedJobId ?? selectedJobId
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApplicationStatus>('ALL')
  const { data: jobs } = useJobs()
  const { data: applications, isLoading, isError, error, refetch } = useHrApplications(jobId || undefined)

  const visible = useMemo(
    () =>
      (applications ?? []).filter(
        (a) =>
          (statusFilter === 'ALL' || a.status === statusFilter) &&
          `${a.candidateName} ${a.candidateEmail} ${a.jobTitle}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [applications, search, statusFilter],
  )
  const fresh = (applications ?? []).filter((a) => a.status === 'APPLIED').length

  return (
    <section className={embedded ? '' : 'mt-12'} aria-label="Candidate applications">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2.5 font-display text-2xl font-semibold text-ink sm:text-3xl">
            {embedded ? 'Applicants' : 'Candidate applications'}
            {fresh > 0 && <Badge variant="accent" dot pulse>{fresh} new</Badge>}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Actual applications from the candidate portal — AI-suggested talent who has not applied is not
            listed here. Opening one marks it viewed for the candidate; moving a status or sending a message
            updates their timeline instantly.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input
            className="h-11 pl-10"
            placeholder="Search candidate, email or role…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search applications"
          />
        </div>
        {!fixedJobId && (
        <select
          value={jobId}
          onChange={(e) => setJobId(e.target.value)}
          aria-label="Filter by job"
          className="h-11 rounded-lg border border-border-strong bg-base-raised px-3.5 text-sm text-ink transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/25 sm:w-60"
        >
          <option value="">All jobs</option>
          {(jobs?.content ?? []).map((job) => (
            <option key={job.id} value={job.id}>{job.structured?.title ?? job.id}</option>
          ))}
        </select>
        )}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ApplicationStatus)}
          aria-label="Filter by status"
          className="h-11 rounded-lg border border-border-strong bg-base-raised px-3.5 text-sm text-ink transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/25 sm:w-48"
        >
          <option value="ALL">All statuses</option>
          {[...HR_STATUSES, 'WITHDRAWN' as ApplicationStatus].map((s) => (
            <option key={s} value={s}>{titleCase(s)}</option>
          ))}
        </select>
      </div>

      <div className="mt-5 space-y-3">
        {isLoading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-card" />)}
        {isError && (
          <EmptyState
            icon={Inbox}
            title="Applications could not be loaded"
            description={apiErrorMessage(error)}
            action={<Button size="sm" onClick={() => refetch()}>Try again</Button>}
          />
        )}
        {applications && applications.length === 0 && !isError && (
          <EmptyState
            icon={Inbox}
            title="No applications yet"
            description="No one has applied to this role yet. AI-suggested talent lives in the Suggested talent pool tab until they apply."
          />
        )}
        {applications && applications.length > 0 && visible.length === 0 && (
          <EmptyState icon={Search} title="No applications match" description="Try a different search, job or status filter." />
        )}
        {visible.map((app, i) => (
          <ApplicationRow key={app.id} app={app} index={i} />
        ))}
      </div>
    </section>
  )
}
