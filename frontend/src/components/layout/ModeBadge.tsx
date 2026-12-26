import { RiaStatusPill } from '@/components/ai/Ria'
import { useModeStore } from '@/store/mode'
import { cn } from '@/lib/utils'

export function ModeBadge({ className }: { className?: string }) {
  const mode = useModeStore((s) => s.mode)
  return (
    <RiaStatusPill
      className={cn('max-w-full', className)}
      message={mode === 'offline' ? 'Backend unavailable — start backend and retry' : 'Ria is ready'}
    />
  )
}
