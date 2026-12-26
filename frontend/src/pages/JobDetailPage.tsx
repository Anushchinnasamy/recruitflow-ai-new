import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Calendar,
  Globe,
  MapPin,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  Inbox,
  Mail,
  Sparkles,
  Users2,
  Pencil,
  Trash2,
} from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { MatchCardSkeleton } from '@/components/ui/Skeleton'
import { StagedLoader } from '@/components/ui/StagedLoader'
import { JobStatusBadge } from '@/components/ui/StatusBadge'
import { MatchCard } from '@/components/matches/MatchCard'
import { AuditTimeline } from '@/components/jobs/AuditTimeline'
import { useDeleteJob, useJob, useJobAudit, useRetryRanking } from '@/hooks/useJobs'
import { JobFormDialog } from '@/components/jobs/JobFormDialog'
import { SalaryPackage } from '@/components/jobs/Salary'
import { HrApplicationsSection } from '@/components/hr/HrApplicationsSection'
import { JobInvitationsSection } from '@/components/hr/JobInvitationsSection'
import { useHrApplications } from '@/hooks/useCandidate'
import { useJobInvitations } from '@/hooks/useInvitations'
import { useExceptions, useMatches } from '@/hooks/useMatching'
import { useApproveEnrichment, useAwaitingEnrichment, useDeclineEnrichment } from '@/hooks/useEnrichment'
import { useCandidates } from '@/hooks/useCandidates'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import { cn, formatDateTime } from '@/lib/utils'
import type { AiRecommendation, Candidate, Match } from '@/types'

// Only two *honest* stages: the vector search is genuinely fast (a couple seconds),
// but scoring is one sequential AI Service call per candidate - that's where nearly
// all real wait time goes, often 10-40s+ per candidate on a local model. Exception
// rules + the actual DB save are sub-second and have no distinct signal from the
// backend anyway (matches only ever appear all at once, never incrementally - see
// CONVENTIONS.md Phase 5), so a separate "Saving..." stage was actively misleading:
// found live, it could sit there for minutes while scoring was still the real work in
// progress, making a fast DB write look like the bottleneck.
const RANKING_STAGES = [
  { label: 'Searching the candidate pool', durationMs: 2000 },
  { label: 'Scoring candidates with Gemini (server-side, one call per candidate)', durationMs: 999999 },
]

const RECOMMENDATION_FILTERS: Array<{ label: string; value: AiRecommendation | 'ALL' }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Proceed', value: 'PROCEED' },
  { label: 'Review recommended', value: 'REVIEW_RECOMMENDED' },
  { label: 'Not recommended', value: 'NOT_RECOMMENDED' },
]

const SCORE_FILTERS: Array<{ label: string; value: number }> = [
  { label: 'Any score', value: 0 },
  { label: '80+', value: 80 },
  { label: '60+', value: 60 },
  { label: '40+', value: 40 },
]

function matchesCandidateSearch(candidate: Candidate | undefined, candidateId: string, query: string): boolean {
  if (!query) return true
  const name = candidate?.name ?? `Candidate ${candidateId.slice(0, 8)}`
  return name.toLowerCase().includes(query.toLowerCase())
}

interface MatchFilterState {
  search: string
  setSearch: (v: string) => void
  recommendation: AiRecommendation | 'ALL'
  setRecommendation: (v: AiRecommendation | 'ALL') => void
  minScore: number
  setMinScore: (v: number) => void
}

function filterMatches(matches: Match[], candidateMap: Map<string, Candidate>, filters: MatchFilterState): Match[] {
  return matches.filter(
    (m) =>
      matchesCandidateSearch(candidateMap.get(m.candidateId), m.candidateId, filters.search) &&
      (filters.recommendation === 'ALL' || m.aiRecommendation === filters.recommendation) &&
      m.score >= filters.minScore,
  )
}

/** Shared between the shortlist and exceptions tabs - name search, rank/score threshold, and AI recommendation, the three things HR actually filters a candidate list by. */
function MatchFilterBar({ filters }: { filters: MatchFilterState }) {
  return (
    <div className="mb-4 space-y-2.5">
      <div className="relative max-w-xs">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
        <Input
          className="h-9 pl-10 text-sm"
          placeholder="Search by candidate name…"
          value={filters.search}
          onChange={(e) => filters.setSearch(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SCORE_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => filters.setMinScore(f.value)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                filters.minScore === f.value
                  ? 'border-accent-500/30 bg-accent-500/12 text-accent-400'
                  : 'border-border-strong bg-transparent text-ink-secondary hover:text-ink',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="h-4 w-px bg-border" />
        <div className="flex flex-wrap gap-1.5">
          {RECOMMENDATION_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => filters.setRecommendation(f.value)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                filters.recommendation === f.value
                  ? 'border-accent-500/30 bg-accent-500/12 text-accent-400'
                  : 'border-border-strong bg-transparent text-ink-secondary hover:text-ink',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function JobDetailPage() {
  const { jobId } = useParams<{ jobId: string }>()
  const navigate = useNavigate()

  const queryClient = useQueryClient()
  const { data: job, isLoading: jobLoading } = useJob(jobId)
  const { data: matches, isLoading: matchesLoading } = useMatches(jobId)
  const matchCount = matches?.content.length ?? 0
  const { data: exceptions } = useExceptions(jobId, matchCount > 0)
  const { data: audit } = useJobAudit(jobId)
  const { data: candidates } = useCandidates()
  const { data: awaitingEnrichment } = useAwaitingEnrichment(jobId, job?.status)
  const { data: applicants } = useHrApplications(jobId)
  const { data: invitationStats } = useJobInvitations(jobId)
  const retryRanking = useRetryRanking(jobId)
  const deleteJob = useDeleteJob()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const approveEnrichment = useApproveEnrichment(jobId)
  const declineEnrichment = useDeclineEnrichment(jobId)

  const [search, setSearch] = useState('')
  const [recommendation, setRecommendation] = useState<AiRecommendation | 'ALL'>('ALL')
  const [minScore, setMinScore] = useState(0)
  const matchFilters: MatchFilterState = { search, setSearch, recommendation, setRecommendation, minScore, setMinScore }

  // Belt-and-suspenders on top of useMatches/useExceptions/useJob's own (now
  // self-contained, race-free) polling: the moment matches visibly finishes (0 -> N),
  // force an immediate refetch of job status and the dashboard list too, rather than
  // waiting for their own next independent poll tick to notice.
  useEffect(() => {
    if (matchCount > 0 && jobId) {
      queryClient.invalidateQueries({ queryKey: ['exceptions', jobId] })
      queryClient.invalidateQueries({ queryKey: ['job', jobId] })
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
    }
  }, [matchCount, jobId, queryClient])

  const candidateMap = new Map((candidates ?? []).map((c) => [c.id, c]))
  // Suggested talent pool = AI shortlist only. Real applicants (matchOrigin
  // APPLIED) belong in the Applicants tab / pipeline, never here.
  const suggestedMatches = (matches?.content ?? []).filter((m) => m.matchOrigin !== 'APPLIED')
  const filteredMatches = filterMatches(suggestedMatches, candidateMap, matchFilters)
  const filteredExceptions = exceptions ? filterMatches(exceptions.content, candidateMap, matchFilters) : []
  const isRanking = job?.status === 'PROCESSING' && (matches?.content.length ?? 0) === 0
  // Two independent triggers share the same awaiting-enrichment row/banner mechanics
  // (see RankingService's blocking vs. advisory rows): a deficit blocks ranking
  // outright (isRanking stays true, no matches yet); a weak shortlist is advisory -
  // the job is already READY with real matches, this is just an offer to search for
  // better ones.
  const isDeficitApproval =
    job?.status === 'PROCESSING' && awaitingEnrichment?.awaiting === true && awaitingEnrichment.blocking !== false
  const isWeakQualityApproval =
    job?.status === 'READY' && awaitingEnrichment?.awaiting === true && awaitingEnrichment.blocking === false

  const handleRetry = () => {
    retryRanking.mutate(undefined, {
      onSuccess: () => toast.success('Ranking retried'),
      onError: (e) => toast.error(apiErrorMessage(e)),
    })
  }

  const handleApproveEnrichment = () => {
    approveEnrichment.mutate(undefined, {
      onSuccess: () => toast.success('External sourcing approved'),
      onError: (e) => toast.error(apiErrorMessage(e)),
    })
  }

  const handleDeclineEnrichment = () => {
    declineEnrichment.mutate(undefined, {
      onSuccess: () => toast.success('External sourcing declined - ranking with the internal pool'),
      onError: (e) => toast.error(apiErrorMessage(e)),
    })
  }

  if (jobLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-card bg-base-elevated" />
        <div className="grid gap-4 sm:grid-cols-2">
          <MatchCardSkeleton />
          <MatchCardSkeleton />
        </div>
      </div>
    )
  }

  if (!job) {
    return <EmptyState icon={ScrollText} title="Job not found" />
  }

  const skills = job.structured?.skills ?? []

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => navigate('/jobs')} className="mb-5 -ml-2">
        <ArrowLeft className="h-4 w-4" /> All jobs
      </Button>

      <Card className="mb-8 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-medium text-ink">
              {job.structured?.title || 'Untitled role'}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-secondary">
              {job.structured?.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {job.structured.location}
                </span>
              )}
              {job.structured?.years_exp != null && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3.5 w-3.5" /> {job.structured.years_exp}+ yrs
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> Posted {formatDateTime(job.createdAt)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <JobStatusBadge status={job.status} />
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
            {confirmDelete ? (
              <>
                <Button size="sm" variant="danger" loading={deleteJob.isPending} onClick={() => deleteJob.mutate(job.id, { onSuccess: () => { toast.success('Job deleted'); navigate('/jobs') }, onError: (e) => toast.error(apiErrorMessage(e)) })}>Confirm delete</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          <Badge variant="violet"><Sparkles className="h-3 w-3" /> Gemini-powered matching</Badge>
          {job.structured?.seniority && <Badge variant="accent">{job.structured.seniority}</Badge>}
          {skills.map((s) => (
            <Badge key={s} variant="neutral">
              {s}
            </Badge>
          ))}
        </div>

        <div className="mt-4 rounded-lg border border-border bg-base-raised px-4 py-3">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-tertiary">Salary package</p>
          <SalaryPackage salary={job} ignoreDisclosed />
        </div>

        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-ink-faint hover:text-ink-tertiary">Original job description</summary>
          <p className="mt-2 whitespace-pre-wrap rounded-lg bg-base-raised p-3 text-ink-secondary">{job.rawJd}</p>
        </details>
      </Card>

      {job.status === 'FAILED' && (
        <Card className="mb-8 border-danger/40 bg-danger/5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
              <div>
                <p className="font-medium text-ink">Ranking failed</p>
                <p className="mt-1 text-sm text-ink-secondary">
                  {job.failureReason ?? 'Ranking gave up after retrying — the Gemini AI service may have been unreachable.'}
                </p>
              </div>
            </div>
            <Button size="sm" onClick={handleRetry} disabled={retryRanking.isPending}>
              <RefreshCw className="h-3.5 w-3.5" /> {retryRanking.isPending ? 'Retrying...' : 'Retry ranking'}
            </Button>
          </div>
        </Card>
      )}

      {isDeficitApproval && (
        <Card className="mb-8 border-warn/40 bg-warn/5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex gap-3">
              <Globe className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
              <div>
                <p className="font-medium text-ink">Not enough internal candidates</p>
                <p className="mt-1 text-sm text-ink-secondary">
                  Short of the threshold of {awaitingEnrichment?.candidateThreshold} candidate
                  {awaitingEnrichment?.candidateThreshold === 1 ? '' : 's'}
                  {awaitingEnrichment?.skills.length ? ` for: ${awaitingEnrichment.skills.join(', ')}` : ''}. Approve to
                  search external sources like GitHub, or decline to rank now with whatever's in the internal pool.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDeclineEnrichment}
                disabled={declineEnrichment.isPending || approveEnrichment.isPending}
              >
                Decline
              </Button>
              <Button size="sm" onClick={handleApproveEnrichment} disabled={declineEnrichment.isPending || approveEnrichment.isPending}>
                Approve external sourcing
              </Button>
            </div>
          </div>
        </Card>
      )}

      {isWeakQualityApproval && (
        <Card className="mb-8 border-info/40 bg-info/5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex gap-3">
              <Globe className="mt-0.5 h-5 w-5 shrink-0 text-info" />
              <div>
                <p className="font-medium text-ink">No strong matches in the internal pool</p>
                <p className="mt-1 text-sm text-ink-secondary">
                  None of the ranked candidates cleared review clean
                  {awaitingEnrichment?.skills.length ? ` for: ${awaitingEnrichment.skills.join(', ')}` : ''}. The
                  shortlist below is real, just worth a second opinion - approve to search external sources like
                  GitHub for stronger candidates, or decline to keep it as-is.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDeclineEnrichment}
                disabled={declineEnrichment.isPending || approveEnrichment.isPending}
              >
                Decline
              </Button>
              <Button size="sm" onClick={handleApproveEnrichment} disabled={declineEnrichment.isPending || approveEnrichment.isPending}>
                Approve external sourcing
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Tabs defaultValue="applicants">
        <TabsList className="flex-wrap">
          <TabsTrigger value="applicants">
            <Inbox className="h-3.5 w-3.5" /> Applicants {applicants ? `(${applicants.length})` : ''}
          </TabsTrigger>
          <TabsTrigger value="suggested">
            <Users2 className="h-3.5 w-3.5" /> Suggested talent pool {matches ? `(${suggestedMatches.length})` : ''}
          </TabsTrigger>
          <TabsTrigger value="invitations">
            <Mail className="h-3.5 w-3.5" /> Invitations {invitationStats ? `(${invitationStats.invited})` : ''}
          </TabsTrigger>
          <TabsTrigger value="exceptions">
            <ShieldAlert className="h-3.5 w-3.5" /> Exceptions {exceptions ? `(${exceptions.totalElements})` : ''}
          </TabsTrigger>
          <TabsTrigger value="audit">
            <ScrollText className="h-3.5 w-3.5" /> Audit trail {audit ? `(${audit.totalElements})` : ''}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="applicants">
          <HrApplicationsSection fixedJobId={job.id} embedded />
        </TabsContent>

        <TabsContent value="invitations">
          <JobInvitationsSection jobId={job.id} />
        </TabsContent>

        <TabsContent value="suggested">
          <p className="mb-4 max-w-2xl text-sm text-ink-secondary">
            AI-suggested talent pool — these candidates were shortlisted by matching and invited to apply.
            They are <span className="font-medium text-ink">not applicants</span> and do not appear in the
            pipeline until they submit a real application.
          </p>
          {isRanking && isDeficitApproval && (
            <EmptyState
              icon={Globe}
              title="Waiting on a sourcing decision"
              description="See the banner above to approve or decline external sourcing before ranking can continue."
            />
          )}
          {isRanking && !isDeficitApproval && (
            <Card className="px-6">
              <StagedLoader stages={RANKING_STAGES} />
            </Card>
          )}
          {!isRanking && matchesLoading && (
            <div className="grid gap-4 sm:grid-cols-2">
              <MatchCardSkeleton />
              <MatchCardSkeleton />
            </div>
          )}
          {!isRanking && matches && suggestedMatches.length === 0 && (
            <EmptyState
              icon={Sparkles}
              title="No suggested talent yet"
              description="The AI talent pool for this job is empty - it may still be waiting on enrichment, or the pool genuinely has no candidates. Real applicants are in the Applicants tab."
            />
          )}
          {!isRanking && matches && suggestedMatches.length > 0 && (
            <>
              <MatchFilterBar filters={matchFilters} />
              {filteredMatches.length === 0 && (
                <EmptyState icon={Search} title="No candidates match" description="Try a different name, score threshold, or recommendation filter." />
              )}
              {filteredMatches.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {filteredMatches.map((match, i) => (
                    <MatchCard key={match.id} match={match} candidate={candidateMap.get(match.candidateId)} jobId={job.id} index={i} />
                  ))}
                </div>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="exceptions">
          {exceptions && exceptions.content.length === 0 && (
            <EmptyState icon={ShieldAlert} title="No exceptions flagged" description="Every ranked candidate cleared the deterministic rule checks." />
          )}
          {exceptions && exceptions.content.length > 0 && (
            <>
              <MatchFilterBar filters={matchFilters} />
              {filteredExceptions.length === 0 && (
                <EmptyState icon={Search} title="No candidates match" description="Try a different name, score threshold, or recommendation filter." />
              )}
              {filteredExceptions.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {filteredExceptions.map((match, i) => (
                    <MatchCard key={match.id} match={match} candidate={candidateMap.get(match.candidateId)} jobId={job.id} index={i} />
                  ))}
                </div>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="audit">
          {audit && audit.content.length === 0 && (
            <EmptyState icon={ScrollText} title="No decisions yet" description="Approve, reject, or request info on a shortlisted candidate to start the audit trail." />
          )}
          {audit && audit.content.length > 0 && <AuditTimeline entries={audit.content} />}
        </TabsContent>
      </Tabs>
      <JobFormDialog editing={job} open={editing} onOpenChange={setEditing} trigger={false} />
    </div>
  )
}
