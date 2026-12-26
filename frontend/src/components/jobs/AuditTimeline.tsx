import { motion } from 'framer-motion'
import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { formatDateTime, formatRelativeTime } from '@/lib/utils'
import type { AuditEntry } from '@/types'

const ICON: Record<string, React.ReactNode> = {
  APPROVED: <CheckCircle2 className="h-3.5 w-3.5 text-success" />,
  REJECTED: <XCircle className="h-3.5 w-3.5 text-danger" />,
  INFO_REQUESTED: <Clock className="h-3.5 w-3.5 text-info" />,
}

export function AuditTimeline({ entries }: { entries: AuditEntry[] }) {
  return (
    <div className="relative space-y-0">
      {entries.map((entry, i) => (
        <motion.div
          key={entry.id}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3, delay: i * 0.05 }}
          className="relative flex gap-4 pb-6 last:pb-0"
        >
          {i < entries.length - 1 && (
            <div className="absolute left-[19px] top-10 h-[calc(100%-1.5rem)] w-px bg-border" />
          )}
          <Avatar name={entry.actor} size={38} />
          <div className="min-w-0 flex-1 rounded-lg border border-border bg-base-elevated px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                {ICON[entry.action]}
                {entry.actor}
                <span className="font-normal text-ink-tertiary">{entry.details}</span>
              </p>
              <span title={formatDateTime(entry.createdAt)} className="shrink-0 text-xs text-ink-faint">
                {formatRelativeTime(entry.createdAt)}
              </span>
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  )
}
