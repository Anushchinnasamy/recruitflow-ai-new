import { motion } from 'framer-motion'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

export function ThemeToggle({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Light theme' : 'Dark theme'}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-border bg-base-elevated p-1 text-ink-secondary shadow-soft transition hover:border-accent-200 hover:text-ink',
        showLabel && 'pr-3',
        className,
      )}
    >
      <span className="relative flex h-8 w-14 items-center rounded-full bg-base-raised px-1">
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded-full bg-accent-600 text-white shadow-glow',
            dark ? 'ml-auto' : 'ml-0',
          )}
        >
          {dark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </motion.span>
      </span>
      {showLabel && <span className="text-xs font-semibold">{dark ? 'Dark' : 'Light'}</span>}
    </button>
  )
}
