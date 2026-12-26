import { useState } from 'react'
import { motion } from 'framer-motion'
import { CheckCircle2, ChevronDown, Clock, MapPin, MessageSquareWarning, Sparkles, XCircle } from 'lucide-react'
import { MotionCard, CardContent } from '@/components/ui/Card'
import { ScoreRing } from '@/components/ui/ScoreRing'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { DecisionBadge, ExceptionBadge, RecommendationBadge } from '@/components/ui/StatusBadge'
import { splitExceptionReasons } from '@/lib/utils'
import { toast } from '@/components/ui/Toaster'
import { aiProviderLabel, apiErrorMessage, applicationsApi } from '@/lib/api'
import type { Candidate, Match } from '@/types'
import { useApproveMatch, useRejectMatch, useRequestInfo } from '@/hooks/useWorkflow'

export function MatchCard({ match, candidate, jobId, index }: { match: Match; candidate?: Candidate; jobId: string; index: number }) {
  const [expanded, setExpanded] = useState(false)
  const [notesOpen, setNotesOpen] = useState<'reject' | 'info' | null>(null)
  const [notes, setNotes] = useState('')

  const approve = useApproveMatch(jobId)
  const reject = useRejectMatch(jobId)
  const requestInfo = useRequestInfo(jobId)

  const busy = approve.isPending || reject.isPending || requestInfo.isPending
  const reasons = splitExceptionReasons(match.exceptionReason)
  const name = candidate?.name ?? `Candidate ${match.candidateId.slice(0, 8)}`

  const handleApprove = () => {
    approve.mutate(match.id, {
      onSuccess: () => toast.success(`${name} approved`, { icon: <CheckCircle2 className="h-4 w-4 text-success" /> }),
      onError: (e) => toast.error(apiErrorMessage(e)),
    })
  }

  const handleReject = () => {
    reject.mutate(
      { matchId: match.id, hrNotes: notes || undefined },
      {
        onSuccess: () => {
          toast.success(`${name} rejected`)
          setNotesOpen(null)
          setNotes('')
        },
        onError: (e) => toast.error(apiErrorMessage(e)),
      },
    )
  }

  const handleRequestInfo = () => {
    if (!notes.trim()) {
      toast.error('Add a note describing what info you need.')
      return
    }
    const note = notes
    requestInfo.mutate(
      { matchId: match.id, hrNotes: note },
      {
        onSuccess: async () => {
          // Also send it as a message the candidate can reply to, when this
          // match came from a portal application.
          if (match.applicationId) {
            try {
              await applicationsApi.sendMessage(match.applicationId, { body: note, kind: 'INFO_REQUEST' })
              toast.success('Info requested — sent as a message to the candidate')
            } catch {
              toast.success('Info requested', { description: 'The message copy could not be sent; use Messages on the application.' })
            }
          } else {
            toast.success('Info requested')
          }
          setNotesOpen(null)
          setNotes('')
        },
        onError: (e) => toast.error(apiErrorMessage(e)),
      },
    )
  }

  return (
    <MotionCard
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.04, 0.3) }}
    >
      <CardContent className="pt-5">
        <div className="flex items-start gap-4">
          <ScoreRing score={match.score} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Avatar name={name} />
                <div>
                  <p className="font-medium text-ink">{name}</p>
                  <div className="flex items-center gap-2 text-xs text-ink-faint">
                    {candidate?.source && <Badge variant="outline">{candidate.source}</Badge>}
                    {candidate?.structured?.location && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-3 w-3" /> {candidate.structured.location}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <DecisionBadge decision={match.decision} />
            </div>

            <p className={expanded ? 'mt-3 text-sm text-ink-secondary' : 'mt-3 line-clamp-2 text-sm text-ink-secondary'}>
              {match.reasoning}
            </p>
            {match.reasoning.length > 140 && (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="mt-1 inline-flex items-center gap-1 text-xs text-accent-400 hover:text-accent-300"
              >
                {expanded ? 'Show less' : 'Read full reasoning'}
                <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
              </button>
            )}

            {(reasons.length > 0 || match.concerns.length > 0) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {reasons.map((r) => (
                  <ExceptionBadge key={r} reason={r} />
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant={match.matchOrigin === 'APPLIED' ? 'success' : 'info'}>
                {match.matchOrigin === 'APPLIED' ? 'Applicant' : 'Suggested talent'}
              </Badge>
              <RecommendationBadge recommendation={match.aiRecommendation} />
              <Badge variant={match.aiProvider === 'LOCAL_FALLBACK' ? 'warn' : 'violet'}>
                <Sparkles className="h-3 w-3" /> {aiProviderLabel(match.aiProvider)}
              </Badge>
            </div>
            {match.concerns.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-ink-tertiary">
                {match.concerns.map((c) => <li key={c}>• {c}</li>)}
              </ul>
            )}

            {!match.decision && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Button size="sm" variant="success" loading={approve.isPending} onClick={handleApprove} disabled={busy}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => setNotesOpen(notesOpen === 'reject' ? null : 'reject')}
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setNotesOpen(notesOpen === 'info' ? null : 'info')}
                >
                  <MessageSquareWarning className="h-3.5 w-3.5" /> Request info
                </Button>
              </div>
            )}
            {match.decision && (
              <div className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint">
                <Clock className="h-3 w-3" /> Decision recorded
              </div>
            )}

            {notesOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-3 space-y-2 overflow-hidden"
              >
                <Textarea
                  autoFocus
                  rows={2}
                  placeholder={notesOpen === 'reject' ? 'Optional note (kept internal, never emailed as-is)…' : "What info do you need? (e.g. notice period)"}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={notesOpen === 'reject' ? 'danger' : 'primary'}
                    loading={notesOpen === 'reject' ? reject.isPending : requestInfo.isPending}
                    onClick={notesOpen === 'reject' ? handleReject : handleRequestInfo}
                  >
                    Confirm {notesOpen === 'reject' ? 'rejection' : 'request'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setNotesOpen(null)}>
                    Cancel
                  </Button>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </CardContent>
    </MotionCard>
  )
}
