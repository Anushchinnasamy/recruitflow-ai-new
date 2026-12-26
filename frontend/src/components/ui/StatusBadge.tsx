import { AlertTriangle, CheckCircle2, Clock, MailWarning, ShieldAlert, ThumbsDown, ThumbsUp, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { titleCase } from '@/lib/utils'
import type { AiRecommendation, Decision, JobStatus, NotificationStatus } from '@/types'

export function JobStatusBadge({ status }: { status: JobStatus }) {
  if (status === 'PROCESSING')
    return (
      <Badge variant="warn" dot pulse>
        Processing
      </Badge>
    )
  if (status === 'READY')
    return (
      <Badge variant="success" dot>
        Ready
      </Badge>
    )
  if (status === 'FAILED')
    return (
      <Badge variant="danger" dot>
        Failed
      </Badge>
    )
  return <Badge variant="neutral">Closed</Badge>
}

export function DecisionBadge({ decision }: { decision: Decision | null }) {
  if (!decision) return <Badge variant="outline">Pending review</Badge>
  if (decision === 'APPROVED')
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" /> Approved
      </Badge>
    )
  if (decision === 'REJECTED')
    return (
      <Badge variant="danger">
        <XCircle className="h-3 w-3" /> Rejected
      </Badge>
    )
  return (
    <Badge variant="info">
      <Clock className="h-3 w-3" /> Info requested
    </Badge>
  )
}

export function RecommendationBadge({ recommendation }: { recommendation: AiRecommendation }) {
  if (recommendation === 'PROCEED')
    return (
      <Badge variant="success">
        <ThumbsUp className="h-3 w-3" /> Proceed
      </Badge>
    )
  if (recommendation === 'REVIEW_RECOMMENDED')
    return (
      <Badge variant="warn">
        <ShieldAlert className="h-3 w-3" /> Review recommended
      </Badge>
    )
  return (
    <Badge variant="danger">
      <ThumbsDown className="h-3 w-3" /> Not recommended
    </Badge>
  )
}

const EXCEPTION_VARIANT: Record<string, 'warn' | 'info' | 'violet' | 'danger'> = {
  SKILL_GAP: 'warn',
  LOCATION_MISMATCH: 'info',
  CAREER_GAP: 'violet',
  SCORE_OUTLIER: 'danger',
  OVERQUALIFIED: 'violet',
}

export function ExceptionBadge({ reason }: { reason: string }) {
  return (
    <Badge variant={EXCEPTION_VARIANT[reason] ?? 'neutral'}>
      <AlertTriangle className="h-3 w-3" /> {titleCase(reason)}
    </Badge>
  )
}

export function NotificationStatusBadge({ status }: { status: NotificationStatus }) {
  if (status === 'SENT')
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" /> Sent
      </Badge>
    )
  if (status === 'FAILED')
    return (
      <Badge variant="danger">
        <MailWarning className="h-3 w-3" /> Failed
      </Badge>
    )
  return <Badge variant="neutral">Simulated (external candidate)</Badge>
}
