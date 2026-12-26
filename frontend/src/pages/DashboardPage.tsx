import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Briefcase, Gauge, KanbanSquare, Sparkles, Trophy, Users } from 'lucide-react'
import { useJobs } from '@/hooks/useJobs'
import { useAnalytics, usePipeline } from '@/hooks/usePipeline'
import { JobCard } from '@/components/jobs/JobCard'
import { JobFormDialog } from '@/components/jobs/JobFormDialog'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { JobCardSkeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { useAuthStore } from '@/store/auth'
import { titleCase } from '@/lib/utils'

function Kpi({ icon: Icon, label, value, hint, index }: { icon: typeof Briefcase; label: string; value: string | number; hint: string; index: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06, duration: 0.35 }}>
      <Card className="group p-5 transition-all hover:border-accent-500/40 hover:shadow-glow">
        <div className="flex items-center justify-between">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-500/12 text-accent-400">
            <Icon className="h-5 w-5" />
          </span>
          <span className="text-[11px] font-medium uppercase tracking-wider text-ink-faint">{hint}</span>
        </div>
        <p className="mt-4 font-display text-3xl font-semibold text-ink">{value}</p>
        <p className="mt-1 text-sm text-ink-secondary">{label}</p>
      </Card>
    </motion.div>
  )
}

export function DashboardPage() {
  const { data: jobs, isLoading } = useJobs()
  const { data: analytics } = useAnalytics()
  const { data: pipeline } = usePipeline()
  const name = useAuthStore((s) => s.name)
  const topPipeline = useMemo(() => [...(pipeline ?? [])].sort((a, b) => b.score - a.score).slice(0, 5), [pipeline])
  const maxActivity = Math.max(1, ...(analytics?.activity.map((a) => a.value) ?? [1]))
  const maxFunnel = Math.max(1, ...(analytics?.funnel.map((f) => f.count) ?? [1]))
  const maxSkill = Math.max(1, ...(analytics?.topSkills.map((s) => s.count) ?? [1]))

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">Hiring command centre</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            {name ? `Welcome back, ${name.split(' ')[0]}` : 'Dashboard'}
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-ink-secondary">
            Ria-powered shortlists, a live pipeline and every decision in one place.
          </p>
        </div>
        <JobFormDialog />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi index={0} icon={Briefcase} label="Open roles" value={analytics?.openJobs ?? jobs?.totalElements ?? '—'} hint={`${analytics?.totalJobs ?? 0} total`} />
        <Kpi index={1} icon={Users} label="Candidates in pool" value={analytics?.totalCandidates ?? '—'} hint="all sources" />
        <Kpi index={2} icon={Gauge} label="Avg. match score" value={analytics ? `${analytics.avgMatchScore}` : '—'} hint="Ria AI" />
        <Kpi index={3} icon={Trophy} label="Shortlisted / hired" value={analytics ? `${analytics.shortlisted} / ${analytics.hires}` : '—'} hint="pipeline" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-medium text-ink">Pipeline funnel</h2>
            <Link to="/pipeline" className="inline-flex items-center gap-1 text-xs font-medium text-accent-400 hover:text-accent-300">
              Open board <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {(analytics?.funnel ?? []).map((f, i) => (
              <div key={f.stage}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium text-ink-secondary">{titleCase(f.stage)}</span>
                  <span className="text-ink-faint">{f.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-base-raised">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-accent-600 to-accent-400"
                    initial={{ width: 0 }} animate={{ width: `${(f.count / maxFunnel) * 100}%` }}
                    transition={{ delay: 0.1 + i * 0.07, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  />
                </div>
              </div>
            ))}
            {!analytics && <p className="text-sm text-ink-faint">Loading funnel…</p>}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-1">
          <h2 className="mb-4 font-display text-lg font-medium text-ink">Candidate activity</h2>
          <div className="flex h-36 items-end gap-2">
            {(analytics?.activity ?? []).map((a, i) => (
              <div key={a.label} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-[11px] font-medium text-ink-secondary">{a.value}</span>
                <motion.div
                  className="w-full rounded-t-lg bg-gradient-to-t from-accent-600/60 to-accent-400"
                  initial={{ height: 4 }} animate={{ height: `${Math.max(8, (a.value / maxActivity) * 96)}px` }}
                  transition={{ delay: i * 0.05, duration: 0.5 }}
                />
                <span className="text-[11px] text-ink-faint">{a.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-ink-faint">Most-wanted skills</p>
            <div className="space-y-2">
              {(analytics?.topSkills ?? []).slice(0, 4).map((s) => (
                <div key={s.skill} className="flex items-center gap-2 text-xs">
                  <span className="w-28 truncate text-ink-secondary">{s.skill}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-base-raised">
                    <div className="h-full rounded-full bg-violet" style={{ width: `${(s.count / maxSkill) * 100}%` }} />
                  </div>
                  <span className="text-ink-faint">{s.count} roles</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-1">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-medium text-ink">Top of pipeline</h2>
            <Badge variant="violet"><Sparkles className="h-3 w-3" /> Ria AI · Shortlist</Badge>
          </div>
          <div className="space-y-3">
            {topPipeline.map((p) => (
              <Link key={p.id} to="/matching" className="flex items-center gap-3 rounded-xl border border-border bg-base-raised/50 px-3 py-2.5 transition-colors hover:border-accent-500/40">
                <Avatar name={p.candidateName} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{p.candidateName}</p>
                  <p className="truncate text-xs text-ink-faint">{p.jobTitle} · {titleCase(p.stage)}</p>
                </div>
                <span className="font-display text-lg font-semibold text-accent-400">{p.score}</span>
              </Link>
            ))}
            {topPipeline.length === 0 && <p className="text-sm text-ink-faint">No pipeline entries yet.</p>}
          </div>
          <Link to="/pipeline" className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-border-strong py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:border-accent-500/50 hover:text-accent-400">
            <KanbanSquare className="h-4 w-4" /> Manage pipeline
          </Link>
        </Card>
      </div>

      <div className="mb-4 mt-9 flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink">Roles</h2>
          <p className="mt-0.5 text-sm text-ink-secondary">{jobs ? `${jobs.totalElements} tracked` : 'Loading…'}</p>
        </div>
        <Link to="/jobs" className="inline-flex items-center gap-1 text-sm font-medium text-accent-400 hover:text-accent-300">
          All jobs <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <JobCardSkeleton key={i} />)}
        </div>
      )}
      {jobs && jobs.content.length === 0 && (
        <EmptyState icon={Briefcase} title="No jobs yet" description="Create your first role and let AI matching rank the pool." />
      )}
      {jobs && jobs.content.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {jobs.content.slice(0, 6).map((job, i) => <JobCard key={job.id} job={job} index={i} />)}
        </div>
      )}
    </div>
  )
}
