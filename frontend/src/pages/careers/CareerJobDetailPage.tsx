import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowLeft, ArrowRight, Briefcase, Calendar, CheckCircle2, FileText, LogOut, MapPin, Sparkles, Users,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useCandidateApplications, useCandidateProfile, useCareersJob, useCareersJobs } from '@/hooks/useCandidate'
import { isHrRole, useAuthStore } from '@/store/auth'
import { ApplyDialog } from '@/components/candidate/ApplyDialog'
import { ApplicationStatusBadge } from '@/components/candidate/ApplicationBits'
import { CareerJobCard } from '@/components/candidate/CareerJobCard'
import { jobTitle, skillMatch } from '@/components/candidate/utils'
import { SalaryLine, SalaryPackage } from '@/components/jobs/Salary'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiErrorMessage } from '@/lib/api'
import { formatRelativeTime } from '@/lib/utils'

export function CareerJobDetailPage() {
  const { jobId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { role, logout, isAuthenticated } = useAuthStore()
  const authed = isAuthenticated()
  const isCandidate = authed && role === 'CANDIDATE'

  const { data: job, isLoading, isError, error, refetch } = useCareersJob(jobId)
  const { data: allJobs } = useCareersJobs()
  const { data: applications } = useCandidateApplications(isCandidate)
  const { data: profile } = useCandidateProfile(isCandidate)
  const [applyOpen, setApplyOpen] = useState(false)

  const application = applications?.find((a) => a.jobId === jobId)
  const alreadyApplied = !!application && application.status !== 'WITHDRAWN'
  const closed = job ? job.status !== 'READY' : false
  const match = job && profile ? skillMatch(job, profile.skills) : null

  // Arriving from the login redirect with ?apply=1 opens the apply form directly.
  useEffect(() => {
    if (params.get('apply') === '1' && isCandidate && job && !closed && !alreadyApplied) {
      setApplyOpen(true)
    }
  }, [params, isCandidate, job, closed, alreadyApplied])

  const similar = useMemo(
    () => (allJobs ?? []).filter((j) => j.id !== jobId).slice(0, 3),
    [allJobs, jobId],
  )

  const handleApply = () => {
    if (isCandidate) setApplyOpen(true)
    else if (authed && isHrRole(role)) {
      // HR account: offer the switch instead of a dead end.
      logout()
      queryClient.clear()
      navigate(`/candidate/login?next=${encodeURIComponent(`/careers/${jobId}?apply=1`)}`)
    } else {
      navigate(`/candidate/login?next=${encodeURIComponent(`/careers/${jobId}?apply=1`)}`)
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-10" aria-label="Loading role">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-6 h-12 w-2/3" />
        <Skeleton className="mt-4 h-5 w-1/3" />
        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_340px]">
          <Skeleton className="h-96 rounded-card" />
          <Skeleton className="h-72 rounded-card" />
        </div>
      </div>
    )
  }

  if (isError || !job) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={Briefcase}
          title="This role is not available"
          description={apiErrorMessage(error, 'It may have been filled or removed. Browse the roles that are still open.')}
          action={
            <div className="flex gap-2">
              <Link to="/careers">
                <Button size="sm">Browse open roles</Button>
              </Link>
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  const skills = job.structured?.skills ?? []
  const paragraphs = job.rawJd.split(/\n+/).map((p) => p.trim()).filter(Boolean)

  const applyCta = closed ? (
    <Button disabled className="w-full" size="lg">Applications closed</Button>
  ) : alreadyApplied ? (
    <Link to="/candidate/applications" className="block">
      <Button variant="success" className="w-full" size="lg">
        <CheckCircle2 className="h-4 w-4" /> Applied — track it
      </Button>
    </Link>
  ) : (
    <Button className="w-full" size="lg" onClick={handleApply}>
      {application?.status === 'WITHDRAWN' ? 'Re-apply for this role' : 'Apply for this role'}
      <ArrowRight className="h-4 w-4" />
    </Button>
  )

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:px-10 lg:pb-16">
      <Link to="/careers" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-tertiary transition-colors hover:text-accent-700">
        <ArrowLeft className="h-4 w-4" /> All open roles
      </Link>

      <motion.header initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="mt-5 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2">
          {closed ? <Badge variant="neutral">Closed</Badge> : <Badge variant="success" dot>Accepting applications</Badge>}
          {job.structured?.seniority && <Badge variant="accent">{job.structured.seniority}</Badge>}
          {application && <ApplicationStatusBadge status={application.status} />}
          {match != null && !application && (
            <Badge variant={match >= 60 ? 'success' : 'neutral'}>
              <Sparkles className="h-3 w-3" /> {match}% skill match with your profile
            </Badge>
          )}
        </div>
        <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.08] text-ink sm:text-5xl">{jobTitle(job)}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-secondary">
          {job.structured?.location && (
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-accent-700" /> {job.structured.location}</span>
          )}
          {job.structured?.years_exp != null && (
            <span className="inline-flex items-center gap-1.5"><Briefcase className="h-4 w-4 text-accent-700" /> {job.structured.years_exp}+ years experience</span>
          )}
          <span className="inline-flex items-center gap-1.5"><Calendar className="h-4 w-4 text-accent-700" /> Posted {formatRelativeTime(job.createdAt)}</span>
          <SalaryLine salary={job} className="font-medium text-ink" iconClassName="h-4 w-4 text-accent-700" />
          <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-accent-700" /> Small, senior team</span>
        </div>
      </motion.header>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <motion.article
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-card border border-border bg-base-elevated p-6 shadow-soft sm:p-8"
        >
          <h2 className="font-display text-2xl font-semibold text-ink">About the role</h2>
          <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-ink-secondary">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>

          {skills.length > 0 && (
            <>
              <h3 className="mt-8 font-display text-xl font-semibold text-ink">What you will bring</h3>
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {skills.map((skill) => {
                  const have = profile?.skills.some((s) => s.toLowerCase() === skill.toLowerCase())
                  return (
                    <li key={skill} className="flex items-center gap-2.5 rounded-xl border border-border bg-base-raised px-3.5 py-2.5 text-sm text-ink">
                      <span className={have ? 'text-success' : 'text-accent-700'}>
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                      {skill}
                      {have && <span className="ml-auto text-[11px] font-medium text-success">On your profile</span>}
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          <h3 className="mt-8 font-display text-xl font-semibold text-ink">Salary & benefits</h3>
          <SalaryPackage salary={job} className="mt-3 rounded-xl border border-border bg-base-raised px-4 py-3.5" />

          <h3 className="mt-8 font-display text-xl font-semibold text-ink">How hiring works here</h3>
          <ol className="mt-4 space-y-3 text-sm leading-relaxed text-ink-secondary">
            {[
              'Apply with your profile and resume — two minutes, no cover-letter essay required.',
              'Ria scores your match and explains it; a recruiter reviews every shortlist by hand.',
              'Track each stage in your candidate portal, from screening to offer.',
            ].map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-500/12 text-xs font-semibold text-accent-700">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </motion.article>

        {/* Apply rail */}
        <motion.aside
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-card border border-border-strong bg-base-elevated p-6 shadow-glow lg:sticky lg:top-24"
        >
          <h2 className="font-display text-xl font-semibold text-ink">
            {alreadyApplied ? 'Your application' : closed ? 'This role is closed' : 'Interested?'}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            {alreadyApplied
              ? 'It is with the recruiting team. Every update lands on your timeline.'
              : closed
                ? 'Applications are no longer being accepted for this role.'
                : 'Your profile and resume go straight to the recruiting team, with an AI match summary attached.'}
          </p>
          <div className="mt-5">{applyCta}</div>

          {authed && isHrRole(role) && !closed && !alreadyApplied && (
            <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ink-tertiary">
              <LogOut className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              You are signed in as HR — applying will sign you out and switch to candidate sign-in.
            </p>
          )}

          <dl className="mt-6 space-y-3 border-t border-border pt-5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-tertiary">Location</dt>
              <dd className="font-medium text-ink">{job.structured?.location ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-tertiary">Experience</dt>
              <dd className="font-medium text-ink">{job.structured?.years_exp != null ? `${job.structured.years_exp}+ years` : '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-tertiary">Level</dt>
              <dd className="font-medium text-ink">{job.structured?.seniority ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-tertiary">Salary</dt>
              <dd className="font-medium text-ink"><SalaryLine salary={job} /></dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-tertiary">Posted</dt>
              <dd className="font-medium text-ink">{formatRelativeTime(job.createdAt)}</dd>
            </div>
            {profile?.resumeFileName && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-tertiary">Resume on file</dt>
                <dd className="flex max-w-44 items-center gap-1 truncate font-medium text-success">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{profile.resumeFileName}</span>
                </dd>
              </div>
            )}
          </dl>
        </motion.aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl font-semibold text-ink">More open roles</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((j, i) => (
              <CareerJobCard key={j.id} job={j} index={i} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile sticky apply bar */}
      {!alreadyApplied && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-base-elevated/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{jobTitle(job)}</p>
              <p className="truncate text-xs text-ink-faint">
                {job.structured?.location ?? ''}{job.structured?.location ? ' · ' : ''}<SalaryLine salary={job} iconClassName="h-3 w-3" />
              </p>
            </div>
            <div className="w-40 shrink-0">{applyCta}</div>
          </div>
        </div>
      )}

      <ApplyDialog job={job} open={applyOpen} onOpenChange={setApplyOpen} />
    </div>
  )
}
