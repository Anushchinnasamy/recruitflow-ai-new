import * as React from 'react'
import { motion } from 'framer-motion'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-200 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-gradient-to-r from-accent-600 to-accent-500 text-white shadow-[0_12px_28px_-12px_rgba(79,70,229,0.65)] hover:brightness-110 hover:shadow-[0_16px_34px_-12px_rgba(79,70,229,0.7)] disabled:hover:brightness-100',
        secondary:
          'bg-base-elevated text-ink border border-border-strong shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:bg-accent-50 hover:border-accent-200 hover:text-accent-700',
        ghost: 'text-ink-secondary hover:text-ink hover:bg-base-raised',
        outline: 'border border-border-strong text-ink hover:border-accent-500/50 hover:text-accent-400',
        danger: 'bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25',
        success: 'bg-success/15 text-success border border-success/30 hover:bg-success/25',
        link: 'text-accent-700 hover:text-accent-600 underline-offset-4 hover:underline p-0 h-auto',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

type NativeButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart' | 'onAnimationEnd' | 'onAnimationIteration'
>

export interface ButtonProps extends NativeButtonProps, VariantProps<typeof buttonVariants> {
  loading?: boolean
  icon?: React.ReactNode
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, icon, children, disabled, ...props }, ref) => {
    return (
      <motion.button
        ref={ref}
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          icon
        )}
        {children}
      </motion.button>
    )
  },
)
Button.displayName = 'Button'
