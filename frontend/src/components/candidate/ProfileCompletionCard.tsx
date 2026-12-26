import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Circle, FileUp, Sparkles, UserRoundPen } from 'lucide-react'
import type { CandidateProfile } from '@/types'
import { Button } from '@/components/ui/Button'
import { profileReadiness } from './utils'
import { cn } from '@/lib/utils'

export function ProfileCompletionCard({
  profile,
  compact = false,
}: {
  profile: CandidateProfile | undefined
  compact?: boolean
}) {
  const readiness = profileReadiness(profile)
  if (readiness.ready) return null

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-[1.75rem] border border-accent-100 bg-base-elevated shadow-[0_24px_70px_-32px_rgba(79,70,229,0.45)]"
      aria-label="Complete your profile to unlock recommendations"
    >
      <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-accent-100/80 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-accent-100/70 blur-3xl" />
      <div className={cn('relative grid gap-7 p-6 sm:p-8', !compact && 'lg:grid-cols-[1.15fr_0.85fr] lg:p-10')}>
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1.5 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-100">
            <Sparkles className="h-3.5 w-3.5" /> Personalised matches are locked
          </span>
          <h2 className="mt-5 max-w-xl text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Complete your profile to see jobs recommended for you.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-ink-secondary sm:text-base">
            We only recommend roles when we understand your skills and experience. Add a few details — or upload
            your resume and we will fill the profile for you.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/candidate/profile?focus=resume">
              <Button size="lg" className="rounded-full px-6">
                <FileUp className="h-4 w-4" /> Complete with resume
              </Button>
            </Link>
            <Link to="/candidate/profile">
              <Button size="lg" variant="secondary" className="rounded-full px-6">
                <UserRoundPen className="h-4 w-4" /> Fill manually
              </Button>
            </Link>
          </div>
          <p className="mt-4 text-xs text-ink-tertiary">Takes about two minutes. You can still browse and apply to every open role.</p>
        </div>

        <div className="rounded-3xl border border-border bg-base/80 p-5 backdrop-blur sm:p-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-faint">Profile strength</p>
              <p className="mt-1 text-4xl font-bold tracking-tight text-ink">{readiness.percent}%</p>
            </div>
            <Link to="/candidate/profile" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-700 hover:text-accent-600">
              Continue <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuenow={readiness.percent} aria-valuemin={0} aria-valuemax={100}>
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-accent-600 via-accent-500 to-accent-400"
              initial={{ width: 0 }}
              animate={{ width: `${readiness.percent}%` }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
          <ul className="mt-5 space-y-3">
            {readiness.checks.map((check) => (
              <li key={check.label} className="flex items-center gap-3 text-sm">
                {check.done ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-600" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-ink-faint" />
                )}
                <span className={cn('flex-1 font-medium', check.done ? 'text-ink' : 'text-ink-secondary')}>{check.label}</span>
                <span className="max-w-32 truncate text-xs text-ink-tertiary" title={check.hint}>{check.hint}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </motion.section>
  )
}
