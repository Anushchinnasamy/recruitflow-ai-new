import { useNavigate } from 'react-router-dom'
import { Briefcase, Calendar, MapPin } from 'lucide-react'
import { CardContent, CardHeader, CardTitle, MotionCard } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { JobStatusBadge } from '@/components/ui/StatusBadge'
import { formatRelativeTime } from '@/lib/utils'
import { SalaryLine } from './Salary'
import type { Job } from '@/types'

export function JobCard({ job, index }: { job: Job; index: number }) {
  const navigate = useNavigate()
  const skills = job.structured?.skills ?? []
  const title = job.structured?.title || job.rawJd.slice(0, 60)

  return (
    <MotionCard
      interactive
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.4) }}
      onClick={() => navigate(`/jobs/${job.id}`)}
    >
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="truncate">{title}</CardTitle>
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
            <SalaryLine salary={job} ignoreDisclosed className="font-medium text-ink-secondary" iconClassName="h-3 w-3" />
          </div>
        </div>
        <JobStatusBadge status={job.status} />
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {job.structured?.seniority && <Badge variant="accent">{job.structured.seniority}</Badge>}
          {skills.slice(0, 4).map((skill) => (
            <Badge key={skill} variant="neutral">
              {skill}
            </Badge>
          ))}
          {skills.length > 4 && <Badge variant="outline">+{skills.length - 4} more</Badge>}
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-ink-faint">
          <span>Threshold: {job.candidateThreshold} candidates</span>
        </div>
      </CardContent>
    </MotionCard>
  )
}
