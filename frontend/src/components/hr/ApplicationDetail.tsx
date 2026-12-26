import { useState } from 'react'
import {
  AlertTriangle, Briefcase, ChevronDown, Download, ExternalLink, Eye, FileText,
  MapPin, Sparkles,
} from 'lucide-react'
import { useApplicationDetail, useMarkApplicationViewed } from '@/hooks/useMessages'
import { ApplicationTimeline } from '@/components/candidate/ApplicationBits'
import { viewedAt } from '@/components/candidate/utils'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ScoreRing } from '@/components/ui/ScoreRing'
import { Skeleton } from '@/components/ui/Skeleton'
import { toast } from '@/components/ui/Toaster'
import { API_URL, apiErrorMessage } from '@/lib/api'
import { cn, formatDateTime } from '@/lib/utils'
import type { Application, ApplicationDetail as Detail } from '@/types'

function downloadResume(detail: Detail) {
  if (detail.resumeDownloadUrl) {
    const url = /^https?:\/\//i.test(detail.resumeDownloadUrl)
      ? detail.resumeDownloadUrl
      : `${API_URL}${detail.resumeDownloadUrl.startsWith('/') ? '' : '/'}${detail.resumeDownloadUrl}`
    window.open(url, '_blank', 'noopener')
    return
  }
  const text = detail.resumeText ?? detail.extractedResumeText
  if (!text) {
    toast.error('No resume file or extracted text is available for this application yet.')
    return
  }
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = (detail.resumeFileName ?? `${detail.candidateName}-resume`).replace(/\.(pdf|docx?)$/i, '') + '.txt'
  a.click()
  URL.revokeObjectURL(href)
}

function SkillChips({ label, skills, variant }: { label: string; skills: string[]; variant: 'success' | 'warn' | 'neutral' }) {
  if (!skills.length) return null
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {skills.map((s) => (
          <Badge key={s} variant={variant}>{s}</Badge>
        ))}
      </div>
    </div>
  )
}

/**
 * HR application detail: opening it marks the application viewed
 * (POST /applications/{id}/viewed), then GET /applications/{id} supplies the
 * extracted resume, skills match and match reasoning.
 */
export function ApplicationDetail({ app }: { app: Application }) {
  const { data: detail, isLoading, isError, error, refetch } = useApplicationDetail(app.id)
  const [resumeOpen, setResumeOpen] = useState(true)
  useMarkApplicationViewed(app.id, true)

  if (isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-card" />
        <Skeleton className="h-56 rounded-card" />
      </div>
    )
  }
  if (isError || !detail) {
    return (
      <div className="rounded-card border border-border bg-base-raised p-4 text-sm text-ink-secondary">
        <p>{apiErrorMessage(error, 'Application detail could not be loaded')}</p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => refetch()}>Try again</Button>
      </div>
    )
  }

  const resumeText = detail.resumeText ?? detail.extractedResumeText
  const matched = detail.matchedSkills ?? detail.skillsMatch?.matched ?? []
  const missing = detail.missingSkills ?? detail.skillsMatch?.missing ?? []
  const skills = detail.skills ?? detail.candidateSkills ?? []
  const viewed = viewedAt(detail) ?? viewedAt(app)

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5">
        {/* Profile snapshot */}
        <div className="space-y-2 text-sm text-ink-secondary">
          {detail.currentRole && (
            <p className="flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5 text-ink-faint" /> {detail.currentRole}{detail.yearsExp != null ? ` · ${detail.yearsExp} yrs` : ''}</p>
          )}
          {detail.location && (
            <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-ink-faint" /> {detail.location}</p>
          )}
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {detail.linkedin && (
              <a href={detail.linkedin} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-600 hover:underline">
                <ExternalLink className="h-3.5 w-3.5" /> LinkedIn
              </a>
            )}
            {detail.github && (
              <a href={detail.github} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-600 hover:underline">
                <ExternalLink className="h-3.5 w-3.5" /> GitHub
              </a>
            )}
          </p>
          {detail.summary && <p className="leading-relaxed">{detail.summary}</p>}
          {(detail.companies?.length || detail.education?.length) ? (
            <p className="text-xs text-ink-faint">
              {detail.companies?.length ? `Companies: ${detail.companies.join(' · ')}` : ''}
              {detail.companies?.length && detail.education?.length ? '  |  ' : ''}
              {detail.education?.length ? `Education: ${detail.education.join(' · ')}` : ''}
            </p>
          ) : null}
          {viewed && (
            <p className="flex items-center gap-1.5 text-xs text-ink-faint">
              <Eye className="h-3.5 w-3.5" /> Viewed by HR · {formatDateTime(viewed)}
              {detail.viewedBy ? ` · ${detail.viewedBy}` : ''} — candidate sees this on their timeline
            </p>
          )}
        </div>

        {/* Match score, reasoning, skills */}
        <div className="rounded-card border border-border bg-base-raised p-4">
          <div className="flex items-start gap-4">
            {detail.matchScore != null && <ScoreRing score={detail.matchScore} size={56} />}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-600">
                <Sparkles className="h-3.5 w-3.5" /> Match reasoning
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {detail.reasoning ?? detail.skillsMatch?.reasoning ?? 'No match reasoning returned for this application.'}
              </p>
            </div>
          </div>
          {detail.concerns.length > 0 && (
            <ul className="mt-3 space-y-1">
              {detail.concerns.map((c) => (
                <li key={c} className="flex items-start gap-1.5 text-xs text-warn">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {c}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 space-y-3 border-t border-border pt-4">
            <SkillChips label="Matched skills" skills={matched} variant="success" />
            <SkillChips label="Missing skills" skills={missing} variant="warn" />
            {!matched.length && !missing.length && <SkillChips label="Candidate skills" skills={skills} variant="neutral" />}
            {matched.length > 0 && skills.length > 0 && (
              <SkillChips label="All candidate skills" skills={skills} variant="neutral" />
            )}
            <SkillChips label="Role skills" skills={detail.jobSkills ?? []} variant="neutral" />
            {!skills.length && !matched.length && !missing.length && (
              <p className="text-xs text-ink-faint">No extracted skills returned for this application.</p>
            )}
          </div>
        </div>

        {detail.coverLetter && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">Cover letter</p>
            <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-border bg-base-raised p-3.5 text-sm text-ink-secondary">{detail.coverLetter}</p>
          </div>
        )}
      </div>

      <div className="space-y-5">
        {/* Extracted resume */}
        <div className="rounded-card border border-border bg-base-raised">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <FileText className="h-4 w-4 text-accent-600" />
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
              {detail.resumeFileName ?? 'Resume'}
            </p>
            <Button size="sm" variant="secondary" onClick={() => downloadResume(detail)} disabled={!detail.resumeDownloadUrl && !resumeText}>
              <Download className="h-3.5 w-3.5" /> Download
            </Button>
            <button
              onClick={() => setResumeOpen((v) => !v)}
              aria-expanded={resumeOpen}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-ink-tertiary hover:bg-base-elevated hover:text-ink"
            >
              Extracted text <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', resumeOpen && 'rotate-180')} />
            </button>
          </div>
          {resumeOpen && (
            resumeText ? (
              <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words px-4 py-3.5 font-sans text-[13px] leading-relaxed text-ink-secondary">
                {resumeText}
              </pre>
            ) : (
              <p className="px-4 py-6 text-center text-sm text-ink-faint">
                No extracted resume text returned{detail.resumeFileName ? ` for ${detail.resumeFileName}` : ''}.
                {detail.resumeDownloadUrl ? ' Use Download to open the file.' : ''}
              </p>
            )
          )}
        </div>

        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-tertiary">Timeline</p>
          <ApplicationTimeline application={detail} />
        </div>
      </div>
    </div>
  )
}
