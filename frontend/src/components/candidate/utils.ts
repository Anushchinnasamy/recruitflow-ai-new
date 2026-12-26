import type { Application, ApplicationStatus, CandidateProfile, Job } from '@/types'

export const STATUS_META: Record<
  ApplicationStatus,
  { label: string; variant: 'info' | 'violet' | 'accent' | 'warn' | 'success' | 'danger' | 'neutral'; blurb: string }
> = {
  APPLIED: { label: 'Applied', variant: 'info', blurb: 'Application received — awaiting review.' },
  SCREENING: { label: 'Screening', variant: 'violet', blurb: 'The recruiting team is reviewing your profile.' },
  SHORTLISTED: { label: 'Shortlisted', variant: 'accent', blurb: 'You made the shortlist. Interview scheduling is next.' },
  INTERVIEW: { label: 'Interview', variant: 'warn', blurb: 'Interview stage — watch your inbox for invites.' },
  OFFER: { label: 'Offer', variant: 'success', blurb: 'An offer is on the table. Congratulations!' },
  HIRED: { label: 'Hired', variant: 'success', blurb: 'Welcome aboard.' },
  REJECTED: { label: 'Not moving forward', variant: 'danger', blurb: 'This role went another way this time.' },
  WITHDRAWN: { label: 'Withdrawn', variant: 'neutral', blurb: 'You withdrew this application.' },
}

export function isActiveStatus(status: ApplicationStatus): boolean {
  return !['REJECTED', 'WITHDRAWN', 'HIRED'].includes(status)
}

export function jobTitle(job: Job): string {
  return job.structured?.title || job.rawJd.slice(0, 60)
}

/** Client-side skill overlap for "recommended for you" — an estimate, labelled as such. */
export function skillMatch(job: Job, skills: string[]): number | null {
  const wanted = job.structured?.skills ?? []
  if (!wanted.length || !skills.length) return null
  const have = new Set(skills.map((s) => s.toLowerCase()))
  const hits = wanted.filter((s) => have.has(s.toLowerCase())).length
  return Math.round((hits / wanted.length) * 100)
}

export function profileCompleteness(profile: CandidateProfile | undefined): { percent: number; missing: string[] } {
  if (!profile) return { percent: 0, missing: [] }
  const checks: Array<[boolean, string]> = [
    [!!profile.name, 'name'],
    [!!profile.phone, 'phone'],
    [!!profile.location, 'location'],
    [!!profile.currentRole, 'current role'],
    [profile.yearsExp != null, 'experience'],
    [profile.skills.length >= 3, 'at least 3 skills'],
    [!!profile.summary, 'summary'],
    [!!profile.resumeFileName, 'resume'],
    [!!(profile.linkedin || profile.github), 'LinkedIn or GitHub'],
  ]
  const done = checks.filter(([ok]) => ok).length
  return {
    percent: Math.round((done / checks.length) * 100),
    missing: checks.filter(([ok]) => !ok).map(([, label]) => label),
  }
}

export const RESUME_ACCEPT = '.pdf,.doc,.docx,.txt'
export const RESUME_MAX_BYTES = 5 * 1024 * 1024

export function validateResumeFile(file: File): string | null {
  if (!/\.(pdf|doc|docx|txt)$/i.test(file.name)) return 'Resume must be a PDF, Word or text document (.pdf, .doc, .docx, .txt).'
  if (file.size > RESUME_MAX_BYTES) return 'Resume must be 5 MB or smaller.'
  return null
}

export interface ProfileReadiness {
  ready: boolean
  percent: number
  missing: string[]
  checks: Array<{ label: string; done: boolean; hint: string }>
}

/** Recommendations unlock only when matching has real signal: at least
 *  3 skills plus two of experience / location / current role / resume. */
export function profileReadiness(profile: CandidateProfile | undefined): ProfileReadiness {
  const completeness = profileCompleteness(profile)
  if (!profile) return { ready: false, percent: 0, missing: ['profile'], checks: [] }
  const signals = [
    profile.yearsExp != null,
    !!profile.location,
    !!profile.currentRole,
    !!profile.resumeFileName,
  ].filter(Boolean).length
  const checks = [
    { label: 'Add at least 3 skills', done: profile.skills.length >= 3, hint: `${profile.skills.length}/3 added` },
    { label: 'Experience', done: profile.yearsExp != null, hint: profile.yearsExp != null ? `${profile.yearsExp} years` : 'Not added' },
    { label: 'Location', done: !!profile.location, hint: profile.location ?? 'Not added' },
    { label: 'Current role', done: !!profile.currentRole, hint: profile.currentRole ?? 'Not added' },
    { label: 'Resume', done: !!profile.resumeFileName, hint: profile.resumeFileName ?? 'Not uploaded' },
  ]
  return {
    ready: profile.skills.length >= 3 && signals >= 2,
    percent: completeness.percent,
    missing: completeness.missing,
    checks,
  }
}

/** When HR first opened the application, if they have. */
export function viewedAt(application: Application): string | null {
  return application.viewedAt ?? application.firstViewedAt ?? application.lastViewedAt ?? null
}
