import { motion } from 'framer-motion'
import { Check, Eye } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { cn, formatDateTime, formatRelativeTime } from '@/lib/utils'
import { APPLICATION_STAGES, type Application, type ApplicationStatus } from '@/types'
import { STATUS_META, viewedAt } from './utils'

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const meta = STATUS_META[status]
  return (
    <Badge variant={meta.variant} dot pulse={status === 'SCREENING' || status === 'INTERVIEW'}>
      {meta.label}
    </Badge>
  )
}

/** Horizontal Applied → Hired progress; terminal states render as a single note. */
export function ApplicationProgress({ status }: { status: ApplicationStatus }) {
  if (status === 'REJECTED' || status === 'WITHDRAWN') {
    return <p className="text-xs text-ink-tertiary">{STATUS_META[status].blurb}</p>
  }
  const current = APPLICATION_STAGES.indexOf(status)
  return (
    <div aria-label={`Stage ${current + 1} of ${APPLICATION_STAGES.length}: ${STATUS_META[status].label}`}>
      <div className="flex items-center gap-1">
        {APPLICATION_STAGES.map((stage, i) => (
          <div key={stage} className="flex flex-1 items-center gap-1 last:flex-none">
            <span
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors',
                i < current && 'border-success/50 bg-success-bg text-success',
                i === current && 'border-accent-500 bg-accent-500 text-white shadow-glow',
                i > current && 'border-border-strong bg-base-raised text-ink-faint',
              )}
            >
              {i < current ? <Check className="h-3 w-3" /> : i + 1}
            </span>
            {i < APPLICATION_STAGES.length - 1 && (
              <span className={cn('h-0.5 flex-1 rounded-full', i < current ? 'bg-success/60' : 'bg-border')} />
            )}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] font-medium uppercase tracking-wide text-ink-faint">
        <span>Applied</span>
        <span className="text-accent-700">{STATUS_META[status].label}</span>
        <span>Hired</span>
      </div>
    </div>
  )
}

export function ApplicationViewedBadge({ application }: { application: Application }) {
  const at = viewedAt(application)
  if (!at) return null
  return (
    <Badge variant="info" title={formatDateTime(at)}>
      <Eye className="h-3 w-3" /> Application viewed · {formatRelativeTime(at)}
    </Badge>
  )
}

export function ApplicationTimeline({ application }: { application: Application }) {
  const raw = [...application.timeline]
  // Synthesise the viewed entry if the backend reports viewedAt on the
  // application but has not (yet) added it to the timeline array.
  const at = viewedAt(application)
  const hasViewed = raw.some(
    (e) => e.status === 'VIEWED' || (e.type ?? '').toUpperCase().includes('VIEW') || (e.label ?? '').toLowerCase().includes('viewed'),
  )
  if (at && !hasViewed) {
    raw.push({ status: 'VIEWED', note: 'The recruiting team opened your application.', createdAt: at })
  }
  const entries = raw.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    <ol className="relative space-y-4 border-l border-border pl-5">
      {entries.map((entry, i) => (
        <motion.li
          key={`${entry.createdAt}-${entry.status}-${i}`}
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: Math.min(i * 0.05, 0.3) }}
          className="relative"
        >
          <span
            className={cn(
              'absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-base-elevated',
              i === 0 ? 'bg-accent-500' : 'bg-border-strong',
            )}
          />
          <div className="flex flex-wrap items-center gap-2">
            {entry.status === 'VIEWED' ? (
              <Badge variant="info"><Eye className="h-3 w-3" /> Application viewed</Badge>
            ) : (
              <ApplicationStatusBadge status={entry.status} />
            )}
            <span className="text-xs text-ink-faint" title={formatDateTime(entry.createdAt)}>
              {formatRelativeTime(entry.createdAt)}
            </span>
          </div>
          {entry.note && <p className="mt-1 text-sm text-ink-secondary">{entry.note}</p>}
        </motion.li>
      ))}
    </ol>
  )
}
