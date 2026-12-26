import { cn } from '@/lib/utils'
import { initials } from '@/lib/utils'

const PALETTE = ['bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-100']

function hashColor(seed: string) {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash)
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  return (
    <div
      className={cn('flex shrink-0 items-center justify-center rounded-full font-medium', hashColor(name), className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      title={name}
    >
      {initials(name)}
    </div>
  )
}
