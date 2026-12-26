import { useState } from 'react'
import { Search, Users } from 'lucide-react'
import { useCandidates } from '@/hooks/useCandidates'
import { CandidateCard } from '@/components/candidates/CandidateCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { JobCardSkeleton } from '@/components/ui/Skeleton'
import { cn } from '@/lib/utils'
import type { Candidate, CandidateSource } from '@/types'

const SOURCE_FILTERS: Array<{ label: string; value: CandidateSource | 'ALL' }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Internal', value: 'INTERNAL' },
  { label: 'GitHub', value: 'GITHUB' },
  { label: 'External Mock', value: 'EXTERNAL_MOCK' },
  { label: 'Applied via portal', value: 'APPLICATION' },
]

/** Name, skills, location, and current role - what HR would actually type ("react", "bangalore", "sre"). */
function matchesSearch(candidate: Candidate, query: string): boolean {
  if (!query) return true
  const haystack = [
    candidate.name,
    candidate.email,
    candidate.structured?.location,
    candidate.structured?.current_role,
    ...(candidate.structured?.skills ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return haystack.includes(query.toLowerCase())
}

export function CandidatesPage() {
  const { data: candidates, isLoading } = useCandidates()
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState<CandidateSource | 'ALL'>('ALL')

  const filtered = (candidates ?? []).filter(
    (c) => (sourceFilter === 'ALL' || c.source === sourceFilter) && matchesSearch(c, search),
  )

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Candidates</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {candidates ? `${candidates.length} in the pool · search and review applicants` : 'Loading the candidate pool…'}
          </p>
        </div>
      </div>

      {candidates && candidates.length > 0 && (
        <div className="mb-6 space-y-3">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <Input
              className="h-11 pl-10"
              placeholder="Search name, skill, role or location…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SOURCE_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => setSourceFilter(f.value)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  sourceFilter === f.value
                    ? 'border-accent-500/30 bg-accent-500/12 text-accent-400'
                    : 'border-border-strong bg-transparent text-ink-secondary hover:text-ink',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <JobCardSkeleton key={i} />
          ))}
        </div>
      )}

      {candidates && candidates.length === 0 && (
        <EmptyState
          icon={Users}
          title="No candidates yet"
          description="Candidates appear here when they apply through the candidate portal."
        />
      )}

      {candidates && candidates.length > 0 && filtered.length === 0 && (
        <EmptyState icon={Search} title="No candidates match" description="Try a different search term or source filter." />
      )}

      {filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c, i) => (
            <CandidateCard key={c.id} candidate={c} index={i} />
          ))}
        </div>
      )}
    </div>
  )
}
