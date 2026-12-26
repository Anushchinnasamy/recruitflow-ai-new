import { motion } from 'framer-motion'
import { Radar } from 'lucide-react'
import { Skeleton } from '@/components/ui/Skeleton'

export function CandidateLoadingState({ label = 'Loading your workspace…' }: { label?: string }) {
  return (
    <div aria-label={label} className="space-y-5">
      <div className="flex items-center gap-4 rounded-[1.5rem] border border-border bg-base-elevated p-5 shadow-soft">
        <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-600 to-accent-500 text-white shadow-glow">
          <Radar className="h-6 w-6" />
          <motion.span
            className="absolute inset-0 rounded-2xl border-2 border-accent-300"
            animate={{ scale: [1, 1.22], opacity: [0.65, 0] }}
            transition={{ duration: 1.25, repeat: Infinity, ease: 'easeOut' }}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{label}</p>
          <p className="mt-0.5 text-sm text-ink-tertiary">Preparing your profile, applications and matches.</p>
        </div>
        <span className="h-8 w-8 shrink-0 animate-spin rounded-full border-[3px] border-accent-100 border-t-accent-600" aria-hidden />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-[1.5rem]" />)}
      </div>
      <Skeleton className="h-64 rounded-[1.75rem]" />
    </div>
  )
}
