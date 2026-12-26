import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-base-raised border-border-strong text-ink-secondary',
        accent: 'bg-accent-500/12 border-accent-500/30 text-accent-400',
        success: 'bg-success-bg border-success-border text-success',
        danger: 'bg-danger-bg border-danger-border text-danger',
        info: 'bg-info-bg border-info-border text-info',
        warn: 'bg-warn-bg border-warn-border text-warn',
        violet: 'bg-violet-bg border-violet-border text-violet',
        outline: 'bg-transparent border-border-strong text-ink-secondary',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
)

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean
  pulse?: boolean
}

export function Badge({ className, variant, dot, pulse, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
          )}
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
        </span>
      )}
      {children}
    </span>
  )
}
