import type { ReactNode } from 'react'
import { Toaster as Sonner, toast as sonnerToast } from 'sonner'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

export function Toaster() {
  const { theme } = useTheme()
  return (
    <Sonner
      theme={theme}
      position="top-right"
      duration={10000}
      visibleToasts={3}
      expand
      gap={10}
      offset={16}
      toastOptions={{ duration: 10000, className: 'recruitflow-toast' }}
    />
  )
}

type ToastKind = 'success' | 'error' | 'info' | 'warning'
interface ToastOptions {
  description?: string
  duration?: number
  id?: string | number
  icon?: ReactNode
}

const KIND_ICON: Record<ToastKind, ReactNode> = {
  success: <CheckCircle2 className="h-5 w-5 text-accent-600" />,
  error: <XCircle className="h-5 w-5 text-danger" />,
  info: <Info className="h-5 w-5 text-accent-600" />,
  warning: <AlertTriangle className="h-5 w-5 text-ink-secondary" />,
}

function show(kind: ToastKind, title: string, options: ToastOptions = {}) {
  const cleanTitle = title?.trim()
  if (!cleanTitle) return
  // Stable id: repeat/related messages replace the previous card instead of stacking empty boxes.
  const id = options.id ?? `${kind}:${cleanTitle}`
  return sonnerToast.custom(
    (toastId) => (
      <div
        role="status"
        className="relative w-full overflow-hidden rounded-2xl border border-border bg-base-elevated/95 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.45)] backdrop-blur-xl"
      >
        <div className="flex items-start gap-3 p-4 pr-10">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-accent-50 ring-1 ring-inset ring-accent-100">
            {options.icon ?? KIND_ICON[kind]}
          </span>
          <span className="min-w-0 flex-1 pt-0.5">
            <span className="block text-sm font-semibold leading-snug text-ink">{cleanTitle}</span>
            {options.description && (
              <span className="mt-0.5 block text-[13px] leading-snug text-ink-secondary">{options.description}</span>
            )}
          </span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => sonnerToast.dismiss(toastId)}
            className="absolute right-2.5 top-2.5 rounded-full p-1 text-ink-faint transition hover:bg-base-raised hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <span
          aria-hidden
          className={cn(
            'rf-toast-progress absolute bottom-0 left-0 h-[3px] w-full origin-left',
            kind === 'error' ? 'bg-danger' : 'bg-gradient-to-r from-accent-600 to-accent-400',
          )}
        />
      </div>
    ),
    { id, duration: options.duration ?? 10000 },
  )
}

export const toast = {
  success: (title: string, options?: ToastOptions) => show('success', title, options),
  error: (title: string, options?: ToastOptions) => show('error', title, options),
  info: (title: string, options?: ToastOptions) => show('info', title, options),
  warning: (title: string, options?: ToastOptions) => show('warning', title, options),
  dismiss: (id?: string | number) => sonnerToast.dismiss(id),
}
