import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, KanbanSquare, Search } from 'lucide-react'
import { useMovePipeline, usePipeline } from '@/hooks/usePipeline'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import { cn, formatRelativeTime, titleCase } from '@/lib/utils'
import { ALL_PIPELINE_STAGES, PIPELINE_STAGES, type PipelineEntry, type PipelineStage } from '@/types'
import { HrApplicationsSection } from '@/components/hr/HrApplicationsSection'

const STAGE_ACCENT: Record<PipelineStage, string> = {
  APPLIED: 'bg-info', SCREENING: 'bg-violet', SHORTLISTED: 'bg-accent-400',
  INTERVIEW: 'bg-warn', OFFER: 'bg-success', HIRED: 'bg-success', REJECTED: 'bg-danger', WITHDRAWN: 'bg-ink-faint',
}

export function PipelinePage() {
  const { data, isLoading } = usePipeline()
  const move = useMovePipeline()
  const [search, setSearch] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const [overStage, setOverStage] = useState<PipelineStage | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const { hash } = useLocation()
  // Messages icon lands here: jump to the applications/messages section.
  useEffect(() => {
    if (hash === '#candidate-applications') {
      document.getElementById('candidate-applications')?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [hash, data])
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [activeStage, setActiveStage] = useState<PipelineStage>('APPLIED')

  const actualApplicants = useMemo(
    () => (data ?? []).filter((p) => p.matchOrigin !== 'SUGGESTED'),
    [data],
  )
  const filtered = useMemo(
    () => actualApplicants.filter((p) => `${p.candidateName} ${p.jobTitle}`.toLowerCase().includes(search.toLowerCase())),
    [actualApplicants, search],
  )
  const byStage = useMemo(() => {
    const map = new Map<PipelineStage, PipelineEntry[]>()
    ALL_PIPELINE_STAGES.forEach((s) => map.set(s, []))
    filtered.forEach((p) => map.get(p.stage)?.push(p))
    map.forEach((list) => list.sort((a, b) => b.score - a.score))
    return map
  }, [filtered])

  const syncScrollState = useCallback(() => {
    const el = boardRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 8)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8)
    // Nearest column to the left edge = the stage chip to highlight.
    const columns = Array.from(el.querySelectorAll<HTMLElement>('[data-stage]'))
    let nearest: PipelineStage = 'APPLIED'
    let best = Number.POSITIVE_INFINITY
    for (const col of columns) {
      const distance = Math.abs(col.offsetLeft - el.scrollLeft)
      if (distance < best) {
        best = distance
        nearest = col.dataset.stage as PipelineStage
      }
    }
    setActiveStage(nearest)
  }, [])

  useEffect(() => {
    syncScrollState()
    window.addEventListener('resize', syncScrollState)
    return () => window.removeEventListener('resize', syncScrollState)
  }, [syncScrollState, filtered.length])

  const scrollBoard = (dir: 1 | -1) => {
    const el = boardRef.current
    if (!el) return
    const column = el.querySelector<HTMLElement>('[data-stage]')
    const amount = column ? column.offsetWidth + 16 : el.clientWidth * 0.85
    el.scrollBy({ left: dir * amount, behavior: 'smooth' })
  }

  const scrollToStage = (stage: PipelineStage) => {
    const el = boardRef.current
    const column = el?.querySelector<HTMLElement>(`[data-stage="${stage}"]`)
    if (!el || !column) return
    el.scrollTo({ left: column.offsetLeft, behavior: 'smooth' })
    setActiveStage(stage)
  }

  const doMove = (entry: PipelineEntry, stage: PipelineStage) => {
    if (entry.stage === stage) return
    move.mutate({ entryId: entry.id, stage }, {
      onSuccess: () => toast.success(`${entry.candidateName} → ${titleCase(stage)}`),
      onError: (e) => toast.error(apiErrorMessage(e)),
    })
  }
  const step = (entry: PipelineEntry, dir: 1 | -1) => {
    const i = PIPELINE_STAGES.indexOf(entry.stage)
    if (i < 0) return // Rejected/Withdrawn: drag back onto the board instead
    const next = PIPELINE_STAGES[i + dir]
    if (next) doMove(entry, next)
  }

  const navButton =
    'inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-base-elevated text-ink-secondary shadow-soft transition-colors hover:border-accent-500/50 hover:text-accent-600 disabled:cursor-not-allowed disabled:opacity-35'

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Pipeline</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Actual applicants only — AI-suggested talent appears here only after they apply. Swipe or scroll
            sideways for every stage — Applied to Hired, plus Rejected and Withdrawn. Drag cards between
            stages, or use the arrows on a card. {data ? `${actualApplicants.length} applicants in motion.` : ''}
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="h-11 pl-10" placeholder="Search candidate or role…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {isLoading && <div className="flex gap-4 overflow-hidden">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-72 w-72 shrink-0 rounded-card" />)}</div>}
      {data && filtered.length === 0 && (
        <div className="mb-4">
          <EmptyState
            icon={KanbanSquare}
            title={search ? 'No candidates match your search' : 'Pipeline is empty'}
            description={search ? 'Try a different search — every stage is still on the board below.' : 'When candidates actually apply, they appear here across every stage below. Suggested talent stays in each job\'s talent pool until then.'}
          />
        </div>
      )}

      {data && (
        <>
          {/* Stage jump chips + scroll buttons */}
          <div className="mb-3 flex items-center gap-2">
            <button onClick={() => scrollBoard(-1)} disabled={!canScrollLeft} className={navButton} aria-label="Scroll pipeline left">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="no-scrollbar flex flex-1 snap-x gap-1.5 overflow-x-auto py-0.5" role="tablist" aria-label="Pipeline stages">
              {ALL_PIPELINE_STAGES.map((stage) => (
                <button
                  key={stage}
                  role="tab"
                  aria-selected={activeStage === stage}
                  onClick={() => scrollToStage(stage)}
                  className={cn(
                    'flex shrink-0 snap-start items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                    activeStage === stage
                      ? 'border-accent-500/40 bg-accent-500/12 text-accent-700'
                      : 'border-border-strong text-ink-secondary hover:text-ink',
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', STAGE_ACCENT[stage])} />
                  {titleCase(stage)}
                  <span className="opacity-70">{byStage.get(stage)?.length ?? 0}</span>
                </button>
              ))}
            </div>
            <button onClick={() => scrollBoard(1)} disabled={!canScrollRight} className={navButton} aria-label="Scroll pipeline right">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="relative">
            {canScrollLeft && (
              <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-base to-transparent" aria-hidden />
            )}
            {canScrollRight && (
              <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-base to-transparent" aria-hidden />
            )}
            <div
              ref={boardRef}
              onScroll={syncScrollState}
              tabIndex={0}
              role="region"
              aria-label="Pipeline board — scroll horizontally to see all stages"
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') { e.preventDefault(); scrollBoard(1) }
                if (e.key === 'ArrowLeft') { e.preventDefault(); scrollBoard(-1) }
              }}
              className="pipeline-scroll -mx-4 flex snap-x snap-mandatory touch-pan-x gap-4 overflow-x-auto overscroll-x-contain scroll-smooth px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
            >
              {ALL_PIPELINE_STAGES.map((stage) => {
                const entries = byStage.get(stage) ?? []
                const terminal = stage === 'REJECTED' || stage === 'WITHDRAWN'
                return (
                  <section
                    key={stage}
                    data-stage={stage}
                    onDragOver={(e) => { e.preventDefault(); setOverStage(stage) }}
                    onDragLeave={() => setOverStage((s) => (s === stage ? null : s))}
                    onDrop={(e) => {
                      e.preventDefault(); setOverStage(null)
                      const entry = actualApplicants.find((p) => p.id === (dragId ?? e.dataTransfer.getData('text/plain')))
                      if (entry) doMove(entry, stage)
                      setDragId(null)
                    }}
                    className={cn(
                      'flex w-[82vw] max-w-80 shrink-0 snap-start flex-col rounded-card border bg-base-elevated/60 transition-colors sm:w-72',
                      overStage === stage ? 'border-accent-500/60 bg-accent-500/5' : 'border-border',
                    )}
                    aria-label={`${titleCase(stage)} column, ${entries.length} candidates`}
                  >
                    <header className="flex items-center gap-2 px-4 py-3.5">
                      <span className={cn('h-2 w-2 rounded-full', STAGE_ACCENT[stage])} />
                      <h2 className="flex-1 text-sm font-semibold text-ink">{titleCase(stage)}</h2>
                      <Badge variant="neutral">{entries.length}</Badge>
                    </header>
                    <div className="max-h-[70dvh] flex-1 space-y-2.5 overflow-y-auto px-3 pb-3">
                      {entries.map((entry, i) => (
                        <motion.article
                          key={entry.id}
                          layout
                          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.25) }}
                          draggable
                          onDragStart={(e) => { setDragId(entry.id); (e as unknown as React.DragEvent).dataTransfer?.setData('text/plain', entry.id) }}
                          onDragEnd={() => { setDragId(null); setOverStage(null) }}
                          className={cn('cursor-grab rounded-xl border border-border bg-base-raised p-3.5 shadow-soft active:cursor-grabbing', dragId === entry.id && 'opacity-50')}
                        >
                          <div className="flex items-center gap-2.5">
                            <Avatar name={entry.candidateName} size={34} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-ink">{entry.candidateName}</p>
                              <p className="truncate text-xs text-ink-faint">{entry.jobTitle}</p>
                              <Badge variant="success" className="mt-1">Applicant</Badge>
                            </div>
                            <span className={cn('font-display text-lg font-semibold', entry.score >= 80 ? 'text-success' : entry.score >= 60 ? 'text-accent-400' : 'text-ink-tertiary')}>
                              {entry.score}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
                            <span className="text-[11px] text-ink-faint">{formatRelativeTime(entry.updatedAt)}</span>
                            <div className="flex gap-1">
                              <button onClick={() => step(entry, -1)} disabled={terminal || stage === 'APPLIED'} className="rounded-md border border-border-strong p-1.5 text-ink-secondary transition-colors hover:border-accent-500/50 hover:text-accent-400 disabled:opacity-30" aria-label={`Move ${entry.candidateName} back`}>
                                <ChevronLeft className="h-3.5 w-3.5" />
                              </button>
                              <button onClick={() => step(entry, 1)} disabled={terminal || stage === 'HIRED'} className="rounded-md border border-border-strong p-1.5 text-ink-secondary transition-colors hover:border-accent-500/50 hover:text-accent-400 disabled:opacity-30" aria-label={`Move ${entry.candidateName} forward`}>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </motion.article>
                      ))}
                      {entries.length === 0 && (
                        <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-ink-faint">Drop candidates here</p>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          </div>
        </>
      )}
      <div id="candidate-applications">
        <HrApplicationsSection />
      </div>
    </div>
  )
}
