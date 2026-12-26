import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Building2, CalendarClock, MapPin, PartyPopper, Sparkles, X } from 'lucide-react'
import { isActionableInvitation, useCandidateInvitations, useDeclineInvitation } from '@/hooks/useInvitations'
import { ApplyDialog } from './ApplyDialog'
import { SalaryLine } from '@/components/jobs/Salary'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage, careersApi, invitationsApi } from '@/lib/api'
import { formatRelativeTime } from '@/lib/utils'
import type { CandidateInvitation, Job } from '@/types'
import { useQueryClient } from '@tanstack/react-query'

function InvitationCard({ invitation, index }: { invitation: CandidateInvitation; index: number }) {
  const queryClient = useQueryClient()
  const decline = useDeclineInvitation()
  const [applyJob, setApplyJob] = useState<Job | null>(null)
  const [loadingJob, setLoadingJob] = useState(false)
  const cardRef = useRef<HTMLElement>(null)
  const viewedSent = useRef(false)

  // Viewed on open: once the card is actually seen on screen, tell the
  // backend (INVITED -> VIEWED) so HR conversion stats and the badge update.
  useEffect(() => {
    if (invitation.status !== 'INVITED' || viewedSent.current) return
    const el = cardRef.current
    if (!el) return
    const markViewed = () => {
      if (viewedSent.current) return
      viewedSent.current = true
      invitationsApi
        .markViewed(invitation.id)
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['candidate-invitations'] })
          queryClient.invalidateQueries({ queryKey: ['job-invitations'] })
        })
        .catch(() => {
          viewedSent.current = false // retry next time it is opened
        })
    }
    if (typeof IntersectionObserver === 'undefined') {
      markViewed()
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          markViewed()
          observer.disconnect()
        }
      },
      { threshold: 0.4 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [invitation.id, invitation.status, queryClient])

  const handleApply = async () => {
    setLoadingJob(true)
    try {
      // Fetch the real job so the standard apply flow (drafts, resume) is reused.
      const job = await careersApi.get(invitation.jobId)
      setApplyJob(job)
    } catch (e) {
      toast.error(apiErrorMessage(e, 'This role could not be loaded'))
    } finally {
      setLoadingJob(false)
    }
  }

  const handleDecline = () => {
    decline.mutate(invitation.id, {
      onSuccess: () => toast.success('Invitation declined', { description: 'We will not nudge you about this role again.' }),
      onError: (e) => toast.error(apiErrorMessage(e, 'Could not decline this invitation')),
    })
  }

  return (
    <motion.article
      ref={cardRef}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.05, 0.3), duration: 0.35 }}
      className="candidate-card border-accent-500/30 p-5"
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-500/12 text-accent-700">
          <PartyPopper className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/careers/${invitation.jobId}`} className="font-display text-lg font-medium text-ink hover:text-accent-600">
              {invitation.jobTitle}
            </Link>
            <Badge variant="accent" dot>Invited to apply</Badge>
            <Badge variant={invitation.score >= 70 ? 'success' : invitation.score >= 50 ? 'warn' : 'neutral'}>
              <Sparkles className="h-3 w-3" /> AI match {invitation.score}
            </Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-tertiary">
            {invitation.company && (
              <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" /> {invitation.company}</span>
            )}
            {invitation.location && (
              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {invitation.location}</span>
            )}
            <SalaryLine salary={invitation} className="font-medium text-ink-secondary" iconClassName="h-3 w-3" />
            {invitation.expiresAt && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3 w-3" /> Expires {formatRelativeTime(invitation.expiresAt)}
              </span>
            )}
          </p>
        </div>
      </div>

      {invitation.reasoning && (
        <p className="mt-3 rounded-xl bg-base px-3.5 py-3 text-sm leading-relaxed text-ink-secondary">
          <span className="font-medium text-ink">Why you: </span>
          {invitation.reasoning}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button loading={loadingJob} onClick={handleApply} disabled={decline.isPending}>
          {!loadingJob && 'Apply now'}
          {loadingJob && 'Loading role…'}
        </Button>
        <Link to={`/careers/${invitation.jobId}`}>
          <Button variant="secondary">View role</Button>
        </Link>
        <Button variant="ghost" loading={decline.isPending} onClick={handleDecline} disabled={loadingJob}>
          {!decline.isPending && <><X className="h-4 w-4" /> Not interested</>}
          {decline.isPending && 'Declining…'}
        </Button>
      </div>

      <ApplyDialog job={applyJob} open={!!applyJob} onOpenChange={(open) => !open && setApplyJob(null)} />
    </motion.article>
  )
}

/**
 * "Invited to apply" — AI-suggested roles the candidate was invited to.
 * Renders nothing when there are no actionable invitations.
 */
export function InvitedToApplySection({ className = 'mt-10' }: { className?: string }) {
  const { data, isLoading, isError, error, refetch } = useCandidateInvitations()
  const actionable = (data ?? []).filter(isActionableInvitation)

  if (isLoading) {
    return (
      <section className={className} aria-label="Invited to apply">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-4 h-44 rounded-card" />
      </section>
    )
  }
  if (isError) {
    return (
      <section className={className} aria-label="Invited to apply">
        <EmptyState
          icon={PartyPopper}
          title="Invitations could not be loaded"
          description={apiErrorMessage(error)}
          action={<Button size="sm" onClick={() => refetch()}>Try again</Button>}
        />
      </section>
    )
  }
  if (actionable.length === 0) return null

  return (
    <section className={className} aria-label="Invited to apply">
      <div className="mb-4">
        <h2 className="flex flex-wrap items-center gap-2.5 font-display text-2xl font-semibold text-ink">
          Invited to apply
          <Badge variant="accent" dot pulse>{actionable.length} new</Badge>
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Ria matched your profile to these roles and the team invited you to apply. Applying takes two minutes
          with your saved profile.
        </p>
      </div>
      <div className="space-y-3">
        {actionable.map((inv, i) => (
          <InvitationCard key={inv.id} invitation={inv} index={i} />
        ))}
      </div>
    </section>
  )
}
