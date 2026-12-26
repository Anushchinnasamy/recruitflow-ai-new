import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, Pencil, Search, Trash2 } from 'lucide-react'
import { useDeleteJob, useJobs } from '@/hooks/useJobs'
import { JobFormDialog } from '@/components/jobs/JobFormDialog'
import { JobCard } from '@/components/jobs/JobCard'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { JobCardSkeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Job, JobStatus } from '@/types'

const STATUS_FILTERS: Array<{ label: string; value: JobStatus | 'ALL' }> = [
  { label: 'All', value: 'ALL' }, { label: 'Open', value: 'READY' },
  { label: 'Processing', value: 'PROCESSING' }, { label: 'Closed', value: 'CLOSED' }, { label: 'Failed', value: 'FAILED' },
]

function matchesSearch(job: Job, q: string) {
  if (!q) return true
  return [job.structured?.title, job.structured?.location, ...(job.structured?.skills ?? []), job.rawJd]
    .filter(Boolean).join(' ').toLowerCase().includes(q.toLowerCase())
}

export function JobsPage() {
  const { data, isLoading } = useJobs()
  const deleteJob = useDeleteJob()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<JobStatus | 'ALL'>('ALL')
  const [editing, setEditing] = useState<Job | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const filtered = useMemo(
    () => (data?.content ?? []).filter((j) => (status === 'ALL' || j.status === status) && matchesSearch(j, search)),
    [data, search, status],
  )

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Jobs</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {data ? `${data.totalElements} role${data.totalElements === 1 ? '' : 's'} · create, edit, close or delete` : 'Loading roles…'}
          </p>
        </div>
        <JobFormDialog />
      </div>

      <div className="mb-6 space-y-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="h-11 pl-10" placeholder="Search title, skill or location…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button key={f.value} onClick={() => setStatus(f.value)}
              className={cn('rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                status === f.value ? 'border-accent-500/40 bg-accent-500/12 text-accent-400' : 'border-border-strong text-ink-secondary hover:text-ink')}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <JobCardSkeleton key={i} />)}</div>}
      {data && filtered.length === 0 && (
        <EmptyState icon={Briefcase} title="No jobs match" description="Try another search, or create a new role." />
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((job, i) => (
          <div key={job.id} className="flex flex-col gap-2">
            <JobCard job={job} index={i} />
            <div className="flex items-center gap-2 px-1">
              <Button size="sm" variant="secondary" onClick={() => setEditing(job)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
              <Link to={`/jobs/${job.id}`} className="text-sm font-medium text-accent-400 hover:text-accent-300">Shortlist →</Link>
              <span className="flex-1" />
              {confirmDelete === job.id ? (
                <>
                  <Button size="sm" variant="danger" loading={deleteJob.isPending}
                    onClick={() => deleteJob.mutate(job.id, {
                      onSuccess: () => { toast.success('Job deleted'); setConfirmDelete(null) },
                      onError: (e) => toast.error(apiErrorMessage(e)),
                    })}>Confirm delete</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(job.id)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <JobFormDialog editing={editing} open={!!editing} onOpenChange={(o) => !o && setEditing(null)} trigger={false} />
    </div>
  )
}
