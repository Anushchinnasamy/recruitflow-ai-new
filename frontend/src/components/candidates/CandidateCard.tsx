import { Briefcase, MapPin, Mail } from 'lucide-react'
import { MotionCard, CardContent, CardHeader } from '@/components/ui/Card'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { titleCase } from '@/lib/utils'
import type { Candidate } from '@/types'

const SOURCE_VARIANT = {
  INTERNAL: 'accent',
  GITHUB: 'info',
  EXTERNAL_MOCK: 'neutral',
  APPLICATION: 'success',
} as const

export function CandidateCard({ candidate, index }: { candidate: Candidate; index: number }) {
  const skills = candidate.structured?.skills ?? []

  return (
    <MotionCard initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.3) }}>
      <CardHeader>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={candidate.name} size={40} />
          {/* min-w-0 on both this and the flex parent above - without it a flex item's
              default min-width is its content's natural width, so a long name/email
              never shrinks and pushes the source badge (right, shrink-0) past the
              card's edge instead of the text truncating. */}
          <div className="min-w-0">
            <p className="truncate font-medium text-ink" title={candidate.name}>
              {candidate.name}
            </p>
            <p className="flex items-center gap-1 text-xs text-ink-faint" title={candidate.email}>
              <Mail className="h-3 w-3 shrink-0" /> <span className="truncate">{candidate.email}</span>
            </p>
          </div>
        </div>
        <Badge variant={SOURCE_VARIANT[candidate.source]} className="shrink-0">
          {titleCase(candidate.source)}
        </Badge>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-tertiary">
          {candidate.structured?.current_role && <span>{candidate.structured.current_role}</span>}
          {candidate.structured?.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {candidate.structured.location}
            </span>
          )}
          {candidate.structured?.years_exp != null && (
            <span className="inline-flex items-center gap-1">
              <Briefcase className="h-3 w-3" /> {candidate.structured.years_exp}+ yrs
            </span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {candidate.structured?.seniority && <Badge variant="accent">{candidate.structured.seniority}</Badge>}
          {skills.slice(0, 5).map((s) => (
            <Badge key={s} variant="neutral">
              {s}
            </Badge>
          ))}
          {skills.length > 5 && <Badge variant="outline">+{skills.length - 5} more</Badge>}
        </div>

      </CardContent>
    </MotionCard>
  )
}
