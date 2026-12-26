import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Sparkles } from 'lucide-react'
import { toast } from '@/components/ui/Toaster'
import { cn } from '@/lib/utils'

export const RIA_NAME = 'Ria'
export const RIA_TITLE = 'Ria — Recruit Intelligence Agent'

export function RiaAvatar({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <motion.span
        className="absolute inset-0 rounded-[30%] bg-accent-300/50"
        animate={{ scale: [1, 1.18], opacity: [0.55, 0] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
      />
      <img src="/images/ria-avatar.svg" alt="" className="relative h-full w-full rounded-[30%] shadow-glow" />
      <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-base-elevated bg-accent-500" />
    </span>
  )
}

export function RiaStatusPill({ message = 'Ria is ready to help', className }: { message?: string; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center gap-2 rounded-full border border-accent-100 bg-base-elevated/90 py-1.5 pl-1.5 pr-3 shadow-soft backdrop-blur', className)}>
      <RiaAvatar size={26} />
      <span className="min-w-0 truncate text-xs font-semibold text-ink">{message}</span>
      <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse text-accent-600" />
    </span>
  )
}

const DEFAULT_STEPS = [
  'Ria is reading profiles and roles',
  'Ria is comparing skills and experience',
  'Ria is preparing match reasoning',
  'Ria is watching for shortlist updates',
]

export function RiaActivityCard({ steps = DEFAULT_STEPS, className }: { steps?: string[]; className?: string }) {
  const [index, setIndex] = useState(0)
  const [active, setActive] = useState(true)
  useEffect(() => {
    setIndex(0)
    setActive(true)
    // One short pass through the steps, then settle into a calm idle state.
    // The spinner must never run forever when no AI action is happening.
    const t = window.setInterval(() => {
      setIndex((i) => {
        if (i >= steps.length - 1) {
          window.clearInterval(t)
          window.setTimeout(() => setActive(false), 1400)
          return i
        }
        return i + 1
      })
    }, 1600)
    const stop = window.setTimeout(() => setActive(false), 9000)
    return () => {
      window.clearInterval(t)
      window.clearTimeout(stop)
    }
  }, [steps.join('|')])

  return (
    <div className={cn('relative overflow-hidden rounded-[1.5rem] border border-accent-100 bg-base-elevated p-4 shadow-soft', className)}>
      <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-accent-100/80 blur-2xl" />
      <div className="relative flex items-center gap-3">
        <RiaAvatar size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">{RIA_TITLE}</p>
          <AnimatePresence mode="wait">
            <motion.p
              key={steps[index]}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.3 }}
              className="mt-0.5 truncate text-xs text-ink-secondary"
            >
              {active ? `${steps[index]}…` : 'Ria is ready — I will update you when AI work starts.'}
            </motion.p>
          </AnimatePresence>
        </div>
        {active ? (
          <span className="h-6 w-6 shrink-0 animate-spin rounded-full border-[3px] border-accent-100 border-t-accent-600" aria-hidden />
        ) : (
          <CheckCircle2 className="h-6 w-6 shrink-0 text-accent-600" aria-hidden />
        )}
      </div>
      <div className="relative mt-3 flex gap-1.5" aria-hidden>
        {steps.map((step, i) => (
          <span key={step} className={cn('h-1 flex-1 rounded-full transition-colors duration-500', !active || i <= index ? 'bg-accent-600' : 'bg-border')} />
        ))}
      </div>
    </div>
  )
}

type RiaToastKind = 'info' | 'success' | 'error' | 'warning'

export function riaNotify(kind: RiaToastKind, title: string, description?: string) {
  const options = {
    description,
    duration: 10000,
    id: 'ria-activity',
    icon: <img src="/images/ria-avatar.svg" alt="" className="h-8 w-8 rounded-[30%]" />,
  }
  if (kind === 'success') return toast.success(title, options)
  if (kind === 'error') return toast.error(title, options)
  if (kind === 'warning') return toast.warning(title, options)
  return toast.info(title, options)
}

export const ria = {
  readingResume: () => riaNotify('info', 'Ria is reading your resume', 'Extracting your skills, experience and strongest highlights.'),
  resumeReady: (skills: number) =>
    riaNotify('success', 'Ria finished reading your resume', skills ? `Found ${skills} skill${skills === 1 ? '' : 's'} ready to add to your profile.` : 'Review the extracted details before applying them.'),
  comparingRole: (role: string) => riaNotify('info', `Ria is comparing you with ${role}`, 'Checking skills, experience and role fit, then preparing the reasoning.'),
  matchReady: (score?: number | null) =>
    riaNotify('success', 'Ria prepared your match summary', score != null ? `Your AI match is ${score}/100. The recruiting team can now review the reasoning.` : 'The recruiting team can now review your application.'),
  shortlistReady: () => riaNotify('success', 'Ria prepared the shortlist', 'Candidates are ranked with scores, reasoning and concerns for your review.'),
  resumeDeleted: () => riaNotify('success', 'Ria removed your resume', 'Upload another resume whenever you are ready — I will read it fresh.'),
  rankingCandidates: () => riaNotify('info', 'Ria is ranking candidates', 'Comparing profiles with the role and preparing an explained shortlist.'),
}

export function RiaAiLabel({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-2.5 py-1 text-[11px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-100', className)}>
      <img src="/images/ria-avatar.svg" alt="" className="h-4 w-4 rounded-[30%]" />
      Ria AI · {children}
    </span>
  )
}
