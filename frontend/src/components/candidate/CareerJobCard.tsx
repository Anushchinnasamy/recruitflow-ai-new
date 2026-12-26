import { Link } from 'react-router-dom'
import { ArrowRight, Briefcase, Calendar, CheckCircle2, MapPin, Sparkles } from 'lucide-react'
import { CardContent, CardHeader, CardTitle, MotionCard } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { formatRelativeTime } from '@/lib/utils'
import type { ApplicationStatus, Job } from '@/types'
import { ApplicationStatusBadge } from './ApplicationBits'
import { jobTitle } from './utils'
import { SalaryLine } from '@/components/jobs/Salary'

export function CareerJobCard({
  job,
  index = 0,
  appliedStatus,
  matchPercent,
  onApply,
}: {
  job: Job
  index?: number
  appliedStatus?: ApplicationStatus | null
  matchPercent?: number | null
  onApply?: (job: Job) => void
}) {
  const skills = job.structured?.skills ?? []
  const closed = job.status !== 'READY'
  return (
    <MotionCard
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.4), ease: [0.16, 1, 0.3, 1] }}
      className="group flex flex-col transition-all duration-300 hover:-translate-y-0.5 hover:border-accent-500/40 hover:shadow-glow"
    >
      <CardHeader>
        <div className="min-w-0">
          <Link to={`/careers/${job.id}`} className="hover:text-accent-600">
            <CardTitle className="text-balance">{jobTitle(job)}</CardTitle>
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-tertiary">
            {job.structured?.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {job.structured.location}
              </span>
            )}
            {job.structured?.years_exp != null && (
              <span className="inline-flex items-center gap-1">
                <Briefcase className="h-3 w-3" /> {job.structured.years_exp}+ yrs
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" /> {formatRelativeTime(job.createdAt)}
            </span>
            <SalaryLine salary={job} className="font-medium text-ink-secondary" iconClassName="h-3 w-3" />
          </div>
        </div>
        {appliedStatus ? (
          <ApplicationStatusBadge status={appliedStatus} />
        ) : matchPercent != null ? (
          <Badge variant={matchPercent >= 60 ? 'success' : 'neutral'}>
            <Sparkles className="h-3 w-3" /> {matchPercent}% skill match
          </Badge>
        ) : closed ? (
          <Badge variant="neutral">Closed</Badge>
        ) : (
          <Badge variant="success" dot>
            Open
          </Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <p className="line-clamp-2 text-sm leading-relaxed text-ink-secondary">{job.rawJd}</p>
        <div className="mb-5 mt-3.5 flex flex-wrap gap-1.5">
          {job.structured?.seniority && <Badge variant="accent">{job.structured.seniority}</Badge>}
          {skills.slice(0, 4).map((skill) => (
            <Badge key={skill} variant="neutral">
              {skill}
            </Badge>
          ))}
          {skills.length > 4 && <Badge variant="outline">+{skills.length - 4} more</Badge>}
        </div>
        <div className="mt-auto flex items-center gap-2 border-t border-border pt-4">
          <Link to={`/careers/${job.id}`} className="flex-1">
            <Button variant="secondary" className="w-full">
              View role <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Button>
          </Link>
          {onApply && !closed && (
            appliedStatus && appliedStatus !== 'WITHDRAWN' ? (
              <Button variant="success" disabled className="flex-1">
                <CheckCircle2 className="h-4 w-4" /> Applied
              </Button>
            ) : (
              <Button className="flex-1" onClick={() => onApply(job)}>
                {appliedStatus === 'WITHDRAWN' ? 'Re-apply' : 'Apply now'}
              </Button>
            )
          )}
        </div>
      </CardContent>
    </MotionCard>
  )
}
