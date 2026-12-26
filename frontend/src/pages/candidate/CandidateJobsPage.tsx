import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, MapPin, Search, X } from 'lucide-react'
import { useCandidateApplications, useCandidateProfile, useCareersJobs } from '@/hooks/useCandidate'
import { ApplyDialog } from '@/components/candidate/ApplyDialog'
import { CareerJobCard } from '@/components/candidate/CareerJobCard'
import { InvitedToApplySection } from '@/components/candidate/InvitedToApply'
import { profileReadiness, skillMatch } from '@/components/candidate/utils'
import { ProfileCompletionCard } from '@/components/candidate/ProfileCompletionCard'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { JobCardSkeleton } from '@/components/ui/Skeleton'
import { apiErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Job } from '@/types'

type SortMode = 'match' | 'newest'
type AppliedFilter = 'all' | 'open' | 'applied'

export function CandidateJobsPage() {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [location, setLocation] = useState('')
  const [sort, setSort] = useState<SortMode>('match')
  const [appliedFilter, setAppliedFilter] = useState<AppliedFilter>('all')
  const [applyJob, setApplyJob] = useState<Job | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  const allJobs = useCareersJobs()
  const { data: jobs, isLoading, isError, error, refetch } = useCareersJobs(debouncedQuery, location)
  const { data: applications } = useCandidateApplications()
  const { data: profile } = useCandidateProfile()

  const locations = useMemo(
    () => [...new Set((allJobs.data ?? []).map((j) => j.structured?.location).filter(Boolean) as string[])].sort(),
    [allJobs.data],
  )
  const appliedByJob = useMemo(
    () => new Map((applications ?? []).map((a) => [a.jobId, a.status])),
    [applications],
  )

  const readiness = profileReadiness(profile)
  const visible = useMemo(() => {
    const skills = readiness.ready ? profile?.skills ?? [] : []
    const rows = (jobs ?? [])
      .map((job) => ({ job, match: skillMatch(job, skills), status: appliedByJob.get(job.id) ?? null }))
      .filter(({ status }) =>
        appliedFilter === 'all'
          ? true
          : appliedFilter === 'applied'
            ? !!status && status !== 'WITHDRAWN'
            : !status || status === 'WITHDRAWN',
      )
    rows.sort((a, b) =>
      sort === 'match' && readiness.ready
        ? (b.match ?? -1) - (a.match ?? -1) || b.job.createdAt.localeCompare(a.job.createdAt)
        : b.job.createdAt.localeCompare(a.job.createdAt),
    )
    return rows
  }, [jobs, profile?.skills, appliedByJob, appliedFilter, sort, readiness.ready])

  const filtering = debouncedQuery !== '' || location !== '' || appliedFilter !== 'all'
  const clearFilters = () => {
    setQuery('')
    setLocation('')
    setAppliedFilter('all')
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Browse jobs</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {jobs ? `${visible.length} of ${jobs.length} open roles` : 'Loading open roles…'}
            {readiness.ready ? ' · ranked against your profile skills' : ''}
          </p>
        </div>
        <Link to="/candidate/profile" className="text-sm font-medium text-accent-700 hover:text-accent-600">
          Improve your match →
        </Link>
      </div>

      <InvitedToApplySection className="mt-7" />

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input
            className="h-11 pl-10"
            placeholder="Search title, skill or keyword…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search jobs"
          />
          {query && (
            <button onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-faint hover:text-ink" aria-label="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="relative sm:w-56">
          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            aria-label="Filter by location"
            className="flex h-11 w-full appearance-none rounded-lg border border-border-strong bg-base-raised pl-10 pr-8 text-sm text-ink transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/25"
          >
            <option value="">All locations</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortMode)}
          aria-label="Sort jobs"
          className="flex h-11 rounded-lg border border-border-strong bg-base-raised px-3.5 text-sm text-ink transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/25 sm:w-44"
        >
          <option value="match" disabled={!readiness.ready}>Best skill match{readiness.ready ? '' : ' (complete profile)'}</option>
          <option value="newest">Newest first</option>
        </select>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Application filter">
        {([
          ['all', 'All roles'],
          ['open', 'Not applied yet'],
          ['applied', 'Already applied'],
        ] as Array<[AppliedFilter, string]>).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setAppliedFilter(value)}
            aria-pressed={appliedFilter === value}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
              appliedFilter === value
                ? 'border-accent-500/30 bg-accent-500/12 text-accent-700'
                : 'border-border-strong text-ink-secondary hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
        {filtering && (
          <button onClick={clearFilters} className="rounded-full px-3 py-1.5 text-xs font-medium text-ink-tertiary hover:text-accent-700">
            Clear all
          </button>
        )}
      </div>

      {!readiness.ready && profile && <div className="mt-7"><ProfileCompletionCard profile={profile} compact /></div>}

      <div className="mt-6">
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
            title="Jobs could not be loaded"
            description={apiErrorMessage(error)}
            action={<Button size="sm" onClick={() => refetch()}>Try again</Button>}
          />
        )}
        {jobs && visible.length === 0 && !isError && (
          <EmptyState
            icon={Search}
            title={filtering ? 'No roles match those filters' : 'No open roles right now'}
            description={filtering ? 'Try widening the search or clearing the location.' : 'Check back soon — new roles are posted regularly.'}
            action={filtering ? <Button size="sm" variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        )}
        {visible.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map(({ job, match, status }, i) => (
              <CareerJobCard
                key={job.id}
                job={job}
                index={i}
                matchPercent={status ? null : match}
                appliedStatus={status}
                onApply={setApplyJob}
              />
            ))}
          </div>
        )}
      </div>

      <ApplyDialog job={applyJob} open={!!applyJob} onOpenChange={(open) => !open && setApplyJob(null)} />
    </div>
  )
}
