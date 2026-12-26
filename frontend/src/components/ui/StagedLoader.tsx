import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface LoaderStage {
  label: string
  /** Roughly how long this stage takes, in ms - used to auto-advance the message. */
  durationMs: number
}

/**
 * The "what is it actually doing" loader (per the user's brief) - cycles through
 * honest, sequential descriptions of the real pipeline instead of a bare spinner.
 * Never claims to be "done" with a stage before advancing to the next - it loops on
 * the last stage (with an escalating reassurance message) for however long the real
 * call actually takes, since local-LLM latency isn't predictable.
 */
export function StagedLoader({ stages, className }: { stages: LoaderStage[]; className?: string }) {
  const [stageIndex, setStageIndex] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    const startedAt = performance.now()
    const tick = setInterval(() => setElapsedMs(performance.now() - startedAt), 250)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    if (stageIndex >= stages.length - 1) return
    const timer = setTimeout(() => setStageIndex((i) => i + 1), stages[stageIndex].durationMs)
    return () => clearTimeout(timer)
  }, [stageIndex, stages])

  const seconds = Math.floor(elapsedMs / 1000)
  const onLastStage = stageIndex === stages.length - 1
  const showReassurance = onLastStage && seconds > 20

  return (
    <div className={cn('flex flex-col items-center gap-6 py-4 text-center', className)}>
      <div className="relative flex h-20 w-20 items-center justify-center">
        <div className="absolute inset-0 animate-blob rounded-full bg-accent-500/20 blur-xl" />
        <svg className="relative -rotate-90" width={72} height={72}>
          <circle cx={36} cy={36} r={30} fill="none" stroke="#27272a" strokeWidth={4} />
          <motion.circle
            cx={36}
            cy={36}
            r={30}
            fill="none"
            stroke="#fb923c"
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={2 * Math.PI * 30}
            animate={{ strokeDashoffset: [2 * Math.PI * 30, 2 * Math.PI * 30 * 0.15, 2 * Math.PI * 30] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          />
        </svg>
        <span className="absolute font-display text-sm font-medium text-ink-secondary tabular-nums">
          {seconds}s
        </span>
      </div>

      <div className="flex flex-col gap-2.5 min-h-[6.5rem] w-full max-w-xs">
        {stages.slice(0, stageIndex + 1).map((stage, i) => {
          const isCurrent = i === stageIndex
          return (
            <motion.div
              key={stage.label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors',
                isCurrent ? 'bg-accent-500/10 text-ink' : 'text-ink-faint',
              )}
            >
              {isCurrent ? (
                <span className="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                  <span className="absolute h-full w-full animate-ping rounded-full bg-accent-500/50" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-accent-400" />
                </span>
              ) : (
                <Check className="h-3.5 w-3.5 shrink-0 text-success" />
              )}
              <span className="text-left">{stage.label}</span>
            </motion.div>
          )
        })}
      </div>

      <AnimatePresence>
        {showReassurance && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="max-w-xs text-xs text-ink-faint"
          >
            Still working — local model inference can take a couple of minutes depending on load.
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}
