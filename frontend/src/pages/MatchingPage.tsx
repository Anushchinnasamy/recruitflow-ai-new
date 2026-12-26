import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Sparkles } from 'lucide-react'
import { useJobs } from '@/hooks/useJobs'
import { useMatches } from '@/hooks/useMatching'
import { RiaActivityCard, RiaAiLabel } from '@/components/ai/Ria'
import { useCandidates } from '@/hooks/useCandidates'
import { MatchCard } from '@/components/matches/MatchCard'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { MatchCardSkeleton } from '@/components/ui/Skeleton'
import { aiProviderLabel } from '@/lib/api'
import { cn } from '@/lib/utils'

export function MatchingPage() {
  const { data: jobs } = useJobs()
  const [jobId, setJobId] = useState<string>('')
  const [search, setSearch] = useState('')
  const [minScore, setMinScore] = useState(0)

  useEffect(() => {
    if (!jobId && jobs?.content.length) {
      const ready = jobs.content.find((j) => j.status === 'READY') ?? jobs.content[0]
      setJobId(ready.id)
    }
  }, [jobs, jobId])

  const { data: matches, isLoading } = useMatches(jobId || undefined)
  const { data: candidates } = useCandidates()
  const candidateMap = useMemo(() => new Map((candidates ?? []).map((c) => [c.id, c])), [candidates])
  const job = jobs?.content.find((j) => j.id === jobId)
  const provider = matches?.content[0]?.aiProvider
  const filtered = (matches?.content ?? []).filter((m) => {
    const name = candidateMap.get(m.candidateId)?.name ?? m.candidateName ?? ''
    return m.score >= minScore && name.toLowerCase().includes(search.toLowerCase())
  })
  const avg = matches?.content.length
    ? Math.round(matches.content.reduce((a, m) => a + m.score, 0) / matches.content.length)
    : 0

  const selectClass = 'flex h-11 w-full rounded-lg border border-border-strong bg-base-raised px-3.5 text-sm text-ink focus-visible:border-accent-500 focus-visible:outline-none sm:w-80'

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">
            <Sparkles className="h-3.5 w-3.5" /> AI Matching with Ria
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Ranked shortlist, explained</h1><RiaAiLabel>Shortlist</RiaAiLabel></div>
          <p className="mt-1 max-w-xl text-sm text-ink-secondary">
Ria compares every profile with the role, then explains each score with reasoning and concerns for your review. Suggested talent is not an applicant until they apply.
          </p>
        </div>
        <RiaActivityCard className="w-full max-w-md" steps={['Ria is comparing candidates with this role','Ria is calculating match scores','Ria is preparing reasoning and concerns','Ria is keeping the shortlist ready']} />
      </div>

      <Card className="mb-6 p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <select className={selectClass} value={jobId} onChange={(e) => setJobId(e.target.value)} aria-label="Choose a job">
            {(jobs?.content ?? []).map((j) => (
              <option key={j.id} value={j.id}>{j.structured?.title ?? 'Untitled role'} — {j.structured?.location ?? ''}</option>
            ))}
          </select>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <Input className="h-11 pl-10" placeholder="Search candidate…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="flex gap-1.5">
            {[0, 60, 80].map((v) => (
              <button key={v} onClick={() => setMinScore(v)}
                className={cn('rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  minScore === v ? 'border-accent-500/40 bg-accent-500/12 text-accent-400' : 'border-border-strong text-ink-secondary hover:text-ink')}>
                {v === 0 ? 'Any score' : `${v}+`}
              </button>
            ))}
          </div>
        </div>
        {job && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4 text-sm text-ink-secondary">
            <span className="font-medium text-ink">{job.structured?.title}</span>
            {(job.structured?.skills ?? []).map((s) => <Badge key={s} variant="neutral">{s}</Badge>)}
            <span className="flex-1" />
            <Badge variant={provider === 'LOCAL_FALLBACK' ? 'warn' : 'violet'}>
              <Sparkles className="h-3 w-3" /> {aiProviderLabel(provider)}
            </Badge>
            <Badge variant="outline">{matches?.totalElements ?? 0} ranked · avg {avg}</Badge>
            <Link to={`/jobs/${job.id}`} className="text-sm font-medium text-accent-400 hover:text-accent-300">Job detail →</Link>
          </div>
        )}
      </Card>

      {isLoading && <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <MatchCardSkeleton key={i} />)}</div>}
      {!isLoading && filtered.length === 0 && (
        <EmptyState icon={Sparkles} title="No matches to show" description="Pick another role, lower the score filter, or wait for new applications." />
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((match, i) => (
          <MatchCard key={match.id} match={match} candidate={candidateMap.get(match.candidateId)} jobId={jobId} index={i} />
        ))}
      </div>
    </div>
  )
}
