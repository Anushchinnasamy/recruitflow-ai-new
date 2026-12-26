import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Send } from 'lucide-react'
import {
  useApplicationMessages,
  useMarkMessagesRead,
  useSendApplicationMessage,
  useUnreadMessageCount,
} from '@/hooks/useMessages'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { Textarea } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { cn, formatDateTime, formatRelativeTime } from '@/lib/utils'
import type { ApplicationMessage } from '@/types'

export function UnreadBadge({ count, className }: { count?: number; className?: string }) {
  if (!count) return null
  return (
    <span
      className={cn(
        'rounded-full bg-accent-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white',
        className,
      )}
      aria-label={`${count} unread messages`}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

/** Messaging icon with the caller's global unread badge (HR shell + candidate shell). */
export function MessagesIcon({ className }: { className?: string }) {
  const { data: unread } = useUnreadMessageCount()
  return (
    <span className={cn('relative inline-flex', className)}>
      <MessageCircle className="h-5 w-5" />
      {!!unread && (
        <span className="absolute -right-2.5 -top-2 rounded-full bg-accent-500 px-1 text-[9px] font-bold leading-[14px] text-white">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </span>
  )
}

function isMine(message: ApplicationMessage, role: string | null, email: string | null): boolean {
  if (message.senderEmail && email) return message.senderEmail.toLowerCase() === email.toLowerCase()
  const sender = (message.senderRole || '').toUpperCase()
  if (!sender || !role) return false
  if (role === 'CANDIDATE') return sender === 'CANDIDATE'
  return sender === 'HR' || sender === 'ADMIN' || sender === 'RECRUITER'
}

export function MessageThread({
  applicationId,
  otherPartyLabel,
  initialDraft = '',
  kind = 'MESSAGE',
  autoFocus = false,
}: {
  applicationId: string
  otherPartyLabel: string
  initialDraft?: string
  kind?: 'MESSAGE' | 'INFO_REQUEST'
  autoFocus?: boolean
}) {
  const { role, email } = useAuthStore()
  const { data: messages, isLoading, isError, error, refetch } = useApplicationMessages(applicationId)
  const send = useSendApplicationMessage(applicationId)
  const [draft, setDraft] = useState(initialDraft)
  const [sendKind, setSendKind] = useState(kind)
  const scrollRef = useRef<HTMLDivElement>(null)

  useMarkMessagesRead(applicationId, true)

  useEffect(() => setDraft(initialDraft), [initialDraft, applicationId])
  useEffect(() => setSendKind(kind), [kind, applicationId])
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages?.length])

  const submit = () => {
    const body = draft.trim()
    if (!body) return
    send.mutate(
      { body, kind: sendKind },
      {
        onSuccess: () => {
          setDraft('')
          setSendKind('MESSAGE')
          toast.success(sendKind === 'INFO_REQUEST' ? 'Info request sent as a message' : 'Message sent')
        },
        onError: (e) => toast.error(apiErrorMessage(e, 'Could not send this message')),
      },
    )
  }

  return (
    <div>
      <div
        ref={scrollRef}
        className="max-h-80 space-y-3 overflow-y-auto rounded-card border border-border bg-base-deep/40 p-3.5"
        aria-live="polite"
        aria-label={`Messages with ${otherPartyLabel}`}
      >
        {isLoading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
        {isError && (
          <div className="py-6 text-center text-sm text-ink-secondary">
            <p>{apiErrorMessage(error, 'Messages could not be loaded')}</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        )}
        {messages && messages.length === 0 && !isError && (
          <p className="py-8 text-center text-sm text-ink-faint">
            No messages yet. Start the conversation with {otherPartyLabel} below.
          </p>
        )}
        {(messages ?? []).map((message) => {
          const mine = isMine(message, role, email)
          const infoRequest = (message.kind || '').toUpperCase().includes('INFO')
          return (
            <div key={message.id || `${message.createdAt}-${message.body}`} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                  mine
                    ? 'rounded-br-md bg-accent-500 text-white'
                    : 'rounded-bl-md border border-border bg-base-elevated text-ink',
                )}
              >
                {infoRequest && (
                  <p className={cn('mb-1 text-[10px] font-bold uppercase tracking-wide', mine ? 'text-white/80' : 'text-accent-600')}>
                    Info requested
                  </p>
                )}
                <p className="whitespace-pre-wrap break-words">{message.body}</p>
                <p
                  className={cn('mt-1 text-[10px]', mine ? 'text-white/70' : 'text-ink-faint')}
                  title={formatDateTime(message.createdAt)}
                >
                  {mine ? 'You' : (message.senderName ?? otherPartyLabel)} · {formatRelativeTime(message.createdAt)}
                  {mine && message.read ? ' · Read' : ''}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-3">
        {sendKind === 'INFO_REQUEST' && (
          <p className="mb-2 text-xs font-medium text-accent-600">
            This will be sent to {otherPartyLabel} as an info-request message they can reply to here.
          </p>
        )}
        <Textarea
          autoFocus={autoFocus}
          rows={3}
          className="min-h-20"
          placeholder={
            sendKind === 'INFO_REQUEST'
              ? 'What info do you need? (e.g. notice period, current CTC, portfolio link)'
              : `Message ${otherPartyLabel}…`
          }
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
          }}
          aria-label={`Reply to ${otherPartyLabel}`}
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[11px] text-ink-faint">Ctrl/⌘ + Enter to send</span>
          <Button size="sm" onClick={submit} loading={send.isPending} disabled={!draft.trim()}>
            {!send.isPending && <Send className="h-3.5 w-3.5" />}
            {sendKind === 'INFO_REQUEST' ? 'Send info request' : 'Send reply'}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function MessageDialog({
  open,
  onOpenChange,
  applicationId,
  title,
  description,
  otherPartyLabel,
  initialDraft,
  kind,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  applicationId: string
  title: string
  description?: string
  otherPartyLabel: string
  initialDraft?: string
  kind?: 'MESSAGE' | 'INFO_REQUEST'
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent open={open} size="lg" title={title} description={description}>
        {open && (
          <MessageThread
            applicationId={applicationId}
            otherPartyLabel={otherPartyLabel}
            initialDraft={initialDraft}
            kind={kind}
            autoFocus
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
