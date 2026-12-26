import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger

export function DialogContent({
  className,
  children,
  footer,
  open,
  title,
  description,
  size = 'md',
}: {
  className?: string
  children: React.ReactNode
  /**
   * Rendered outside the scrolling body, pinned to the bottom of the panel - the
   * primary action never requires scrolling to reach, even on a short viewport
   * (found live: on a shorter screen the whole panel could render taller than the
   * visible area, with no way to scroll down to the submit button at all, since only
   * the body - not the panel itself - had its own overflow handling).
   */
  footer?: React.ReactNode
  open: boolean
  title: string
  description?: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' }
  return (
    <DialogPrimitive.Portal forceMount>
      <AnimatePresence>
        {open && (
          <>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              />
            </DialogPrimitive.Overlay>
            {/* This outer layer owns the scrolling and centering - a short viewport (or
                a tall form) can always be scrolled to reach any part of the dialog,
                instead of the dialog just being centered off-screen with no way back. */}
            <div className="fixed inset-0 z-50 overflow-y-auto">
              <div className="flex min-h-full items-center justify-center p-4 py-8">
                <DialogPrimitive.Content asChild forceMount>
                  <motion.div
                    className={cn(
                      'flex max-h-[calc(100vh-4rem)] w-full flex-col rounded-card border border-border-strong bg-base-elevated shadow-glow-lg',
                      widths[size],
                      className,
                    )}
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: 8 }}
                    transition={{ type: 'spring', stiffness: 340, damping: 30 }}
                  >
                    <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border p-5">
                      <div>
                        <DialogPrimitive.Title className="font-display text-xl font-medium text-ink">
                          {title}
                        </DialogPrimitive.Title>
                        {description && (
                          <DialogPrimitive.Description className="mt-1 text-sm text-ink-secondary">
                            {description}
                          </DialogPrimitive.Description>
                        )}
                      </div>
                      <DialogPrimitive.Close className="shrink-0 rounded-md p-1.5 text-ink-tertiary transition-colors hover:bg-base-raised hover:text-ink">
                        <X className="h-4 w-4" />
                      </DialogPrimitive.Close>
                    </div>
                    <div className="overflow-y-auto p-5">{children}</div>
                    {footer && <div className="shrink-0 border-t border-border p-5">{footer}</div>}
                  </motion.div>
                </DialogPrimitive.Content>
              </div>
            </div>
          </>
        )}
      </AnimatePresence>
    </DialogPrimitive.Portal>
  )
}
