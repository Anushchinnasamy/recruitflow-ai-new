import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Briefcase, MapPin, Radar, Search, ShieldCheck, Sparkles, TimerReset, X } from 'lucide-react'
import { useCandidateApplications, useCareersJobs } from '@/hooks/useCandidate'
import { isHrRole, useAuthStore } from '@/store/auth'
import { CareerJobCard } from '@/components/candidate/CareerJobCard'
import { ApplyDialog } from '@/components/candidate/ApplyDialog'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { JobCardSkeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import type { Job } from '@/types'

const HOW_IT_WORKS = [
  { icon: Search, title: 'Find your role', text: 'Search open roles by skill, title or city — no account needed to browse.' },
  { icon: Sparkles, title: 'Ria explains your match', text: 'One profile and resume, reused for every application. Ria compares you with the role and prepares the reasoning.' },
  { icon: TimerReset, title: 'Track every step', text: 'Applied → screening → shortlist → interview. Your timeline updates as the team moves.' },
]

export function CareersPage() {
  const navigate = useNavigate()
  const role = useAuthStore((s) => s.role)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated())
  const isCandidate = isAuthenticated && role === 'CANDIDATE'

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [location, setLocation] = useState('')
  const [applyJob, setApplyJob] = useState<Job | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  const allJobs = useCareersJobs()
  const { data: jobs, isLoading, isError, error, refetch, isFetching } = useCareersJobs(debouncedQuery, location)
  const { data: applications } = useCandidateApplications(isCandidate)

  const locations = useMemo(
    () => [...new Set((allJobs.data ?? []).map((j) => j.structured?.location).filter(Boolean) as string[])].sort(),
    [allJobs.data],
  )
  const appliedByJob = useMemo(() => {
    const map = new Map<string, NonNullable<typeof applications>[number]['status']>()
    applications?.forEach((a) => map.set(a.jobId, a.status))
    return map
  }, [applications])

  const handleApply = (job: Job) => {
    if (isCandidate) {
      setApplyJob(job)
    } else if (isAuthenticated && isHrRole(role)) {
      toast.error('You are signed in as HR', {
        description: 'Sign out from the header, then sign in as a candidate to apply.',
      })
    } else {
      navigate(`/candidate/login?next=${encodeURIComponent(`/careers/${job.id}?apply=1`)}`)
    }
  }

  const filtering = debouncedQuery !== '' || location !== ''

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute left-1/4 top-0 h-80 w-80 animate-blob rounded-full bg-accent-600/12 blur-[110px]" />
          <div className="absolute bottom-0 right-1/4 h-80 w-80 animate-blob rounded-full bg-violet/10 blur-[110px]" style={{ animationDelay: '5s' }} />
        </div>
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pb-10 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:px-10">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }} className="max-w-3xl">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-accent-500/30 bg-accent-500/10 px-3 py-1 text-xs font-medium text-accent-700">
              <Radar className="h-3.5 w-3.5" /> RecruitFlow AI careers
            </p>
            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.05] text-ink sm:text-6xl">
              Do work that <span className="text-accent-700">gets noticed.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Ria, our Recruit Intelligence Agent, matches and explains every application before a human reviews it. No black hole — you can
              watch your application move, stage by stage.
            </p>
          </motion.div>
          <motion.img
            src="/images/career-hero.svg"
            alt="Candidate profile matched to open roles"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="hidden w-full rounded-[2rem] border border-border shadow-[0_32px_80px_-36px_rgba(79,70,229,0.55)] lg:block"
          />
          <div className="lg:col-span-2">
          {/* Search */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="glass mt-8 flex flex-col gap-2 rounded-card border border-border-strong p-2 shadow-glow-lg sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <Input
                className="h-12 border-transparent bg-transparent pl-10 focus-visible:ring-0"
                placeholder="Search title, skill or keyword — try “Java” or “React”"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search roles"
              />
              {query && (
                <button onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-faint hover:text-ink" aria-label="Clear search">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="relative sm:w-60">
              <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                aria-label="Filter by location"
                className="flex h-12 w-full appearance-none rounded-lg border border-transparent bg-transparent pl-10 pr-8 text-sm text-ink transition-colors focus-visible:border-accent-500 focus-visible:outline-none"
              >
                <option value="" className="bg-base-elevated">All locations</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc} className="bg-base-elevated">{loc}</option>
                ))}
              </select>
            </div>
          </motion.div>

          {!isCandidate && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25 }}
              className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-tertiary"
            >
              <ShieldCheck className="h-4 w-4 text-accent-700" />
              Create a candidate profile once, then apply to roles in minutes.
              <Link to="/candidate/login" className="font-medium text-accent-700 hover:text-accent-600">
                Sign in →
              </Link>
            </motion.p>
          )}
          </div>
        </div>
      </section>

      {/* Listings */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
              {filtering ? 'Matching roles' : 'Open roles'}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary" aria-live="polite">
              {isLoading
                ? 'Loading roles…'
                : jobs
                  ? `${jobs.length} ${jobs.length === 1 ? 'role' : 'roles'}${location ? ` in ${location}` : ''}${debouncedQuery ? ` matching “${debouncedQuery}”` : ''}${isFetching && !isLoading ? ' · refreshing…' : ''}`
                  : ''}
            </p>
          </div>
          {filtering && (
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setLocation('') }}>
              <X className="h-4 w-4" /> Clear filters
            </Button>
          )}
        </div>

        {isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <JobCardSkeleton key={i} />
            ))}
          </div>
        )}

        {isError && (
          <EmptyState
            icon={Briefcase}
            title="Roles could not be loaded"
            description={apiErrorMessage(error, 'Something went wrong while loading open roles.')}
            action={<Button size="sm" onClick={() => refetch()}>Try again</Button>}
          />
        )}

        {jobs && jobs.length === 0 && !isError && (
          <EmptyState
            icon={Search}
            title={filtering ? 'No roles match that search' : 'No open roles right now'}
            description={
              filtering
                ? 'Try a different skill or location — new roles are posted regularly.'
                : 'Check back soon, or create a candidate account so applying takes one click when a role opens.'
            }
            action={
              filtering ? (
                <Button size="sm" variant="secondary" onClick={() => { setQuery(''); setLocation('') }}>
                  Clear filters
                </Button>
              ) : (
                <Link to="/candidate/signup">
                  <Button size="sm">Create candidate account</Button>
                </Link>
              )
            }
          />
        )}

        {jobs && jobs.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {jobs.map((job, i) => (
              <CareerJobCard
                key={job.id}
                job={job}
                index={i}
                appliedStatus={appliedByJob.get(job.id) ?? null}
                onApply={handleApply}
              />
            ))}
          </div>
        )}

        {/* How it works */}
        <div className="mt-16 grid gap-4 sm:grid-cols-3">
          {HOW_IT_WORKS.map(({ icon: Icon, title, text }, i) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ delay: i * 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="candidate-card p-6"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-500/12 text-accent-700">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 font-display text-lg font-medium text-ink">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <ApplyDialog job={applyJob} open={!!applyJob} onOpenChange={(open) => !open && setApplyJob(null)} />
    </div>
  )
}
