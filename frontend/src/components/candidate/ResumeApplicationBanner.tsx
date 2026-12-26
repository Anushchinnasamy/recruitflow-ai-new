import { useEffect, useState } from 'react'
import { FileClock, Trash2 } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { DRAFT_EVENT, clearDraft, listDrafts, type ApplicationDraft } from '@/lib/applicationDrafts'
import { ApplyDialog } from './ApplyDialog'
import { jobTitle } from './utils'
import { Button } from '@/components/ui/Button'
import { formatRelativeTime } from '@/lib/utils'

/** "Resume your application" cards for unfinished apply drafts (per user+job). */
export function ResumeApplicationBanner({ appliedJobIds }: { appliedJobIds?: Set<string> }) {
  const email = useAuthStore((s) => s.email)
  const userId = useAuthStore((s) => s.userId)
  const userKey = email ?? userId
  const [drafts, setDrafts] = useState<ApplicationDraft[]>([])
  const [resumeDraft, setResumeDraft] = useState<ApplicationDraft | null>(null)

  useEffect(() => {
    const refresh = () => setDrafts(listDrafts(userKey))
    refresh()
    window.addEventListener(DRAFT_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(DRAFT_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [userKey])

  const visible = drafts.filter((d) => !appliedJobIds?.has(d.job.id))
  if (!visible.length && !resumeDraft) return null

  return (
    <>
      <div className="mb-6 space-y-3">
        {visible.map((draft) => (
          <div
            key={draft.job.id}
            className="flex flex-wrap items-center gap-3 rounded-card border border-accent-100 bg-accent-50/70 p-4 sm:p-5"
            role="status"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-500/12 text-accent-700">
              <FileClock className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Resume your application</p>
              <p className="truncate text-xs text-ink-secondary">
                {jobTitle(draft.job)} · saved {formatRelativeTime(draft.updatedAt)} · pick up exactly where you left off
              </p>
            </div>
            <Button size="sm" onClick={() => setResumeDraft(draft)}>Resume application</Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => clearDraft(userKey, draft.job.id)}
              aria-label={`Discard draft for ${jobTitle(draft.job)}`}
            >
              <Trash2 className="h-4 w-4" /> Discard
            </Button>
          </div>
        ))}
      </div>
      <ApplyDialog
        job={resumeDraft?.job ?? null}
        open={!!resumeDraft}
        onOpenChange={(open) => !open && setResumeDraft(null)}
      />
    </>
  )
}
