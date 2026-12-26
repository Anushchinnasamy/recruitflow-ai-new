import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight, Briefcase, CalendarClock, CheckCircle2, FileText, PartyPopper, Search, Sparkles, Trophy,
} from 'lucide-react'
import { useCandidateApplications, useCandidateProfile, useCareersJobs } from '@/hooks/useCandidate'
import { useAuthStore } from '@/store/auth'
import { ApplyDialog } from '@/components/candidate/ApplyDialog'
import { ApplicationProgress, ApplicationStatusBadge } from '@/components/candidate/ApplicationBits'
import { CareerJobCard } from '@/components/candidate/CareerJobCard'
import { InvitedToApplySection } from '@/components/candidate/InvitedToApply'
import { isActiveStatus, profileCompleteness, profileReadiness, skillMatch } from '@/components/candidate/utils'
import { ProfileCompletionCard } from '@/components/candidate/ProfileCompletionCard'
import { CandidateLoadingState } from '@/components/candidate/LoadingState'
import { RiaAiLabel, RiaStatusPill } from '@/components/ai/Ria'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiErrorMessage } from '@/lib/api'
import { formatRelativeTime } from '@/lib/utils'
import type { Job } from '@/types'

function greeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function CandidateDashboardPage() {
  const name = useAuthStore((s) => s.name)
  const profile = useCandidateProfile()
  const applications = useCandidateApplications()
  const jobs = useCareersJobs()
  const [applyJob, setApplyJob] = useState<Job | null>(null)

  const apps = useMemo(() => applications.data ?? [], [applications.data])
  const active = apps.filter((a) => isActiveStatus(a.status))
  const interviews = apps.filter((a) => ['INTERVIEW', 'OFFER'].includes(a.status))
  const completeness = profileCompleteness(profile.data)
  const readiness = profileReadiness(profile.data)
  // Greeting uses the LOGIN/account name only — resume/profile name is separate.
  const firstName = (name ?? 'there').split(' ')[0]

  const appliedByJob = useMemo(() => new Map(apps.map((a) => [a.jobId, a.status])), [apps])
  const recommended = useMemo(() => {
    if (!readiness.ready) return []
    const skills = profile.data?.skills ?? []
    return (jobs.data ?? [])
      .filter((j) => !appliedByJob.has(j.id) || appliedByJob.get(j.id) === 'WITHDRAWN')
      .map((job) => ({ job, match: skillMatch(job, skills) }))
      .sort((a, b) => (b.match ?? 0) - (a.match ?? 0))
      .slice(0, 3)
  }, [jobs.data, profile.data?.skills, appliedByJob, readiness.ready])

  const loading = profile.isLoading || applications.isLoading
  const error = profile.error ?? applications.error

  return (
    <div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
        <div className="flex flex-wrap items-center gap-3"><p className="text-sm font-medium text-accent-700">{greeting()}, {firstName}</p><RiaStatusPill message={readiness.ready ? 'Ria is watching for roles that fit you' : 'Ria needs your profile to recommend roles'} /></div>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink sm:text-4xl">
          {interviews.length > 0
            ? 'You have momentum — keep going.'
            : active.length > 0
              ? 'Your applications are moving.'
              : 'Let us find your next role.'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
          {profile.data?.currentRole
            ? `${profile.data.currentRole}${profile.data.location ? ` · ${profile.data.location}` : ''}${profile.data.yearsExp != null ? ` · ${profile.data.yearsExp} yrs experience` : ''}`
            : 'Complete your profile so AI matching can rank you accurately for every role.'}
        </p>
      </motion.div>

      {error && !loading && (
        <div className="mt-6">
          <EmptyState
            icon={Briefcase}
            title="Your dashboard could not be loaded"
            description={apiErrorMessage(error)}
            action={
              <Button size="sm" onClick={() => { profile.refetch(); applications.refetch() }}>
                Try again
              </Button>
            }
          />
        </div>
      )}

      {/* Stats */}
      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: FileText, label: 'Applications', value: loading ? '—' : apps.length, hint: `${active.length} in progress` },
          { icon: CalendarClock, label: 'Interview / offer', value: loading ? '—' : interviews.length, hint: interviews.length ? 'watch your inbox' : 'none yet — keep applying' },
          { icon: Trophy, label: 'Best AI match', value: loading || !apps.length ? '—' : Math.max(...apps.map((a) => a.matchScore ?? 0)), hint: 'across your applications' },
          { icon: Sparkles, label: 'Profile strength', value: loading ? '—' : `${completeness.percent}%`, hint: completeness.missing.length ? `add ${completeness.missing.slice(0, 2).join(', ')}` : 'complete — nice work' },
        ].map(({ icon: Icon, label, value, hint }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="candidate-card p-4 sm:p-5"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-500/12 text-accent-700">
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <p className="mt-3 font-display text-3xl font-semibold text-ink">{value}</p>
            <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-ink-tertiary">{label}</p>
            <p className="mt-1 truncate text-xs text-ink-faint" title={hint}>{hint}</p>
          </motion.div>
        ))}
      </div>

      {apps.some((a) => a.status === 'HIRED') && (
        <div className="mt-4 flex items-center gap-3 rounded-card border border-success-border bg-success-bg p-5">
          <PartyPopper className="h-6 w-6 shrink-0 text-success" />
          <p className="text-sm text-ink">
            <span className="font-semibold">You are hired.</span> Congratulations — the team will be in touch with onboarding details.
          </p>
        </div>
      )}

      <InvitedToApplySection />

      {/* Recent applications */}
      <section className="mt-10">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-ink">Your applications</h2>
          {apps.length > 0 && (
            <Link to="/candidate/applications" className="inline-flex items-center gap-1 text-sm font-medium text-accent-700 hover:text-accent-600">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {applications.isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-card" />
            ))}
          </div>
        )}

        {applications.data && apps.length === 0 && (
          <EmptyState
            icon={Search}
            title="No applications yet"
            description="Browse open roles and apply in minutes — your profile and resume are reused every time."
            action={
              <Link to="/candidate/jobs">
                <Button size="sm">Browse jobs</Button>
              </Link>
            }
          />
        )}

        <div className="space-y-3">
          {apps.slice(0, 3).map((app, i) => (
            <motion.article
              key={app.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06, duration: 0.4 }}
              className="candidate-card p-5"
            >
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <Link to={`/careers/${app.jobId}`} className="font-display text-lg font-medium text-ink hover:text-accent-600">
                    {app.jobTitle}
                  </Link>
                  <p className="mt-0.5 text-xs text-ink-faint">
                    Applied {formatRelativeTime(app.appliedAt)} · updated {formatRelativeTime(app.updatedAt)}
                  </p>
                </div>
                {app.matchScore != null && (
                  <Badge variant={app.matchScore >= 70 ? 'success' : 'neutral'}>
                    <Sparkles className="h-3 w-3" /> AI match {app.matchScore}
                  </Badge>
                )}
                <ApplicationStatusBadge status={app.status} />
              </div>
              <div className="mt-4">
                <ApplicationProgress status={app.status} />
              </div>
              {app.timeline.length > 0 && (
                <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ink-tertiary">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-700" />
                  {app.timeline[app.timeline.length - 1].note ?? 'Application updated'}
                </p>
              )}
            </motion.article>
          ))}
        </div>
      </section>

      {/* Recommended — only with enough profile signal */}
      <section className="mt-12">
        {profile.isLoading ? (
          <CandidateLoadingState label="Checking your profile…" />
        ) : !readiness.ready ? (
          <ProfileCompletionCard profile={profile.data} />
        ) : (
          <>
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5"><h2 className="text-2xl font-bold tracking-tight text-ink">Recommended for you</h2><RiaAiLabel>Recommendations</RiaAiLabel></div>
                <p className="mt-1 text-sm text-ink-secondary">Ranked by overlap with the skills and experience on your profile.</p>
              </div>
              <Link to="/candidate/jobs" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-accent-700 hover:text-accent-600">
                All jobs <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            {jobs.isLoading && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-[1.5rem]" />)}
              </div>
            )}
            {jobs.data && recommended.length === 0 && (
              <EmptyState icon={Briefcase} title="You have applied to everything open" description="New roles are posted regularly — your applications above are with the recruiting team." />
            )}
            {recommended.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recommended.map(({ job, match }, i) => (
                  <CareerJobCard key={job.id} job={job} index={i} matchPercent={match} appliedStatus={appliedByJob.get(job.id) ?? null} onApply={setApplyJob} />
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <ApplyDialog job={applyJob} open={!!applyJob} onOpenChange={(open) => !open && setApplyJob(null)} />
    </div>
  )
}
