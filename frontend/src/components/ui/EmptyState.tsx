import type { LucideIcon } from 'lucide-react'
import { motion } from 'framer-motion'

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-border-strong bg-base-elevated/50 px-6 py-16 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-base-raised">
        <Icon className="h-5 w-5 text-ink-faint" />
      </div>
      <h3 className="font-display text-lg text-ink">{title}</h3>
      {description && <p className="max-w-sm text-sm text-ink-secondary">{description}</p>}
      {action}
    </motion.div>
  )
}
