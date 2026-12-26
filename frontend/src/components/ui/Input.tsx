import * as React from 'react'
import { cn } from '@/lib/utils'

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-11 w-full rounded-xl border border-border-strong bg-base-elevated shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-3.5 text-sm text-ink placeholder:text-ink-faint',
        'transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-500/10',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
)
Input.displayName = 'Input'

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-32 w-full rounded-xl border border-border-strong bg-base-elevated shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-3.5 py-3 text-sm text-ink placeholder:text-ink-faint',
        'transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-500/10',
        'disabled:cursor-not-allowed disabled:opacity-50 resize-y',
        className,
      )}
      {...props}
    />
  ),
)
Textarea.displayName = 'Textarea'

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('mb-1.5 block text-xs font-medium uppercase tracking-wide text-ink-tertiary', className)}
      {...props}
    />
  )
}

export function FieldError({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <p className="mt-1.5 text-xs text-danger">{children}</p>
}

export function FieldHint({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <p className="mt-1.5 text-xs text-ink-faint">{children}</p>
}
