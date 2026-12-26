// Mirrors the DTOs actually returned by the backend (see each service's web/ package).
// Kept hand-in-sync deliberately - there's no shared schema registry across the
// Java/TypeScript boundary, same tradeoff CONVENTIONS.md documents for the Java side.

export type Role = 'ADMIN' | 'HR' | 'CANDIDATE'

export interface LoginRequest {
  email: string
  password: string
}

export interface AuthUser {
  id: string
  name: string
  email: string
  role: Role
  createdAt?: string
}

export interface LoginResponse {
  token: string
  tokenType: string
  user?: AuthUser
}

export interface CandidateRegisterRequest {
  name: string
  email: string
  password: string
}

export interface PagedResult<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

// ---- Jobs -----------------------------------------------------------------

export type JobStatus = 'PROCESSING' | 'READY' | 'CLOSED' | 'FAILED'

export interface StructuredJd {
  title?: string
  skills?: string[]
  years_exp?: number
  seniority?: string
  location?: string
  [key: string]: unknown
}

export interface SalaryFields {
  /** Annual amount in `salaryCurrency` major units (e.g. rupees for INR). */
  salaryMin?: number | null
  salaryMax?: number | null
  salaryCurrency?: string | null
  /** Fixed component as a percentage of CTC (0-100). */
  salaryFixed?: number | null
  /** Variable component as a percentage of CTC (0-100). */
  salaryVariable?: number | null
  benefits?: string | string[] | null
  /** false = show "Not disclosed" to candidates; HR still sees the package. */
  salaryDisclosed?: boolean | null
}

export interface Job extends SalaryFields {
  id: string
  rawJd: string
  structured: StructuredJd
  status: JobStatus
  candidateThreshold: number
  sendRejectionEmails: boolean
  createdAt: string
  updatedAt: string
  failureReason: string | null
}

export interface CreateJobRequest extends SalaryFields {
  rawJd: string
  candidateThreshold?: number
  sendRejectionEmails?: boolean
  /** Optional client-structured fields; backend Gemini structuring overrides when live. */
  structured?: StructuredJd
  status?: JobStatus
}

export interface UpdateJobRequest extends CreateJobRequest {}

// ---- Candidates -------------------------------------------------------------

export type CandidateSource = 'INTERNAL' | 'GITHUB' | 'EXTERNAL_MOCK' | 'APPLICATION'

export interface StructuredCandidate {
  skills?: string[]
  years_exp?: number
  seniority?: string
  location?: string
  current_role?: string
  [key: string]: unknown
}

export interface Candidate {
  id: string
  name: string
  email: string
  source: CandidateSource
  externalRef: string | null
  structured: StructuredCandidate
  createdAt: string
  updatedAt: string
}

export interface CreateCandidateRequest {
  name: string
  email: string
  source: CandidateSource
  externalRef?: string
  structured: StructuredCandidate
}

export interface UpdateCandidateRequest {
  name: string
  email: string
  structured: StructuredCandidate
}

export interface SeedResult {
  inserted: number
  skippedAsDuplicate: number
  total: number
}

// ---- Matching -----------------------------------------------------------

export type ExceptionReason =
  | 'OVERQUALIFIED'
  | 'SKILL_GAP'
  | 'CAREER_GAP'
  | 'SCORE_OUTLIER'
  | 'LOCATION_MISMATCH'

export type AiRecommendation = 'PROCEED' | 'REVIEW_RECOMMENDED' | 'NOT_RECOMMENDED'

export type Decision = 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED'

/** SUGGESTED = AI talent-pool shortlist (not an applicant). APPLIED = real application. */
export type MatchOrigin = 'SUGGESTED' | 'APPLIED'

export interface Match {
  id: string
  jobId: string
  candidateId: string
  score: number
  reasoning: string
  concerns: string[]
  exceptionReason: string | null // comma-joined ExceptionReason values, or null
  aiRecommendation: AiRecommendation
  decision: Decision | null
  candidateName?: string
  /** Which AI produced this match, when the backend reports it. Gemini is primary. */
  aiProvider?: 'GEMINI' | 'LOCAL_FALLBACK' | string
  matchOrigin?: MatchOrigin | string | null
  stage?: PipelineStage
  /** Present when this match came from a portal application — enables messaging the candidate. */
  applicationId?: string | null
}

export interface SearchRequest {
  jdText: string
  topK?: number
}

export interface SearchMatch {
  candidateId: string
  similarity: number
}

// ---- Enrichment approval ----------------------------------------------------

export interface AwaitingEnrichment {
  awaiting: boolean
  skills: string[]
  candidateThreshold: number
  requestedAt: string | null
  /** true = ranking hasn't happened yet (deficit gate). false = it has, and this is just an advisory offer (weak shortlist, nothing cleared review clean). */
  blocking: boolean
}

export type EnrichmentDecision = 'APPROVED' | 'DECLINED'

export interface EnrichmentApprovalResponse {
  id: string
  jobId: string
  decision: EnrichmentDecision
  actor: string
  createdAt: string
}

// ---- Workflow -------------------------------------------------------------

export interface DecisionRequest {
  hrNotes?: string
}

export interface DecisionResponse {
  id: string
  matchId: string
  jobId: string
  candidateId: string
  decision: Decision
  hrNotes: string | null
  actor: string
  createdAt: string
}

export interface AuditEntry {
  id: string
  jobId: string
  matchId: string
  action: string
  actor: string
  details: string
  createdAt: string
}

export interface User {
  id: string
  name: string
  email: string
  role: Role
  createdAt: string
}

export interface RegisterRequest {
  name: string
  email: string
  password: string
  role: Role
}

// ---- Notifications ----------------------------------------------------------

export type NotificationType =
  | 'SHORTLISTED'
  | 'REJECTED'
  | 'INFO_REQUESTED'
  | 'HR_SHORTLIST_READY'
  | 'ENRICHMENT_APPROVAL_REQUESTED'
  | 'APPLICATION_RECEIVED'
  | 'APPLICATION_STATUS_CHANGED'
  | 'APPLICATION_WITHDRAWN'
  | 'JOB_INVITATION'
  | 'JOB_ALERT'

export type NotificationStatus = 'SENT' | 'FAILED' | 'SIMULATED'

export interface Notification {
  id: string
  recipientEmail: string
  type: NotificationType
  status: NotificationStatus
  relatedJobId: string | null
  relatedMatchId: string | null
  attempts: number
  sentAt: string | null
  createdAt: string
  read?: boolean
  title?: string
  message?: string
}

// ---- Pipeline & analytics (frontend revival) --------------------------------

export type PipelineStage = 'APPLIED' | 'SCREENING' | 'SHORTLISTED' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED' | 'WITHDRAWN'

export const PIPELINE_STAGES: PipelineStage[] = ['APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW', 'OFFER', 'HIRED']

/** Every board column, including terminal stages the progression arrows don't step into. */
export const ALL_PIPELINE_STAGES: PipelineStage[] = [...PIPELINE_STAGES, 'REJECTED', 'WITHDRAWN']

export interface PipelineEntry {
  id: string
  jobId: string
  candidateId: string
  candidateName: string
  jobTitle: string
  stage: PipelineStage
  score: number
  updatedAt: string
  /** Pipeline is actual applicants only (backend filters SUGGESTED out). */
  matchOrigin?: MatchOrigin | string | null
}

export interface Analytics {
  totalJobs: number
  openJobs: number
  totalCandidates: number
  avgMatchScore: number
  shortlisted: number
  hires: number
  funnel: Array<{ stage: PipelineStage; count: number }>
  activity: Array<{ label: string; value: number }>
  topSkills: Array<{ skill: string; count: number }>
  aiProvider: 'GEMINI' | 'LOCAL_FALLBACK'
}

// ---- Candidate portal ---------------------------------------------------------

export interface CandidateProfile {
  id: string
  name: string
  email: string
  phone: string | null
  location: string | null
  currentRole: string | null
  yearsExp: number | null
  skills: string[]
  summary: string | null
  linkedin: string | null
  github: string | null
  resumeFileName: string | null
  resumeUploadedAt: string | null
  aiProvider: string | null
  education?: string[]
  companies?: string[]
  extraction?: import('@/lib/resume').ExtractedResumeProfile
  /** Opt-in for job-alert / invitation emails about matching roles. */
  jobAlertsOptIn?: boolean | null
}

export interface UpdateCandidateProfileRequest {
  name: string
  email?: string
  phone?: string | null
  location?: string | null
  currentRole?: string | null
  yearsExp?: number | null
  skills: string[]
  summary?: string | null
  linkedin?: string | null
  github?: string | null
  jobAlertsOptIn?: boolean
}

export type ApplicationStatus =
  | 'APPLIED'
  | 'SCREENING'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'OFFER'
  | 'HIRED'
  | 'REJECTED'
  | 'WITHDRAWN'

export const APPLICATION_STAGES: ApplicationStatus[] = [
  'APPLIED',
  'SCREENING',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFER',
  'HIRED',
]

export interface ApplicationTimelineEntry {
  /** 'VIEWED' = HR opened the application (not a status change). */
  status: ApplicationStatus | 'VIEWED'
  note: string | null
  createdAt: string
  type?: string | null
  label?: string | null
}

export interface Application {
  id: string
  jobId: string
  jobTitle: string
  candidateId: string
  candidateName: string
  candidateEmail: string
  status: ApplicationStatus
  matchScore: number | null
  reasoning: string | null
  concerns: string[]
  aiProvider: string | null
  coverLetter: string | null
  phone: string | null
  noticePeriod: string | null
  currentCtc: string | null
  expectedCtc: string | null
  resumeFileName: string | null
  appliedAt: string
  updatedAt: string
  timeline: ApplicationTimelineEntry[]
  /** When HR first/last opened this application (POST /applications/{id}/viewed). */
  viewedAt?: string | null
  firstViewedAt?: string | null
  lastViewedAt?: string | null
  viewedBy?: string | null
  unreadMessageCount?: number
}

/** GET /applications/{id} — full HR detail incl. extracted resume + skills match. */
export interface ApplicationDetail extends Application {
  summary?: string | null
  currentRole?: string | null
  location?: string | null
  yearsExp?: number | null
  linkedin?: string | null
  github?: string | null
  education?: string[]
  companies?: string[]
  /** Candidate skills extracted from the resume/profile. */
  skills?: string[]
  candidateSkills?: string[]
  jobSkills?: string[]
  matchedSkills?: string[]
  missingSkills?: string[]
  skillsMatch?: {
    matched?: string[]
    missing?: string[]
    matchedSkills?: string[]
    missingSkills?: string[]
    score?: number | null
    reasoning?: string | null
  } | null
  /** Extracted resume text (any of the backend's field names, normalised in lib/api). */
  resumeText?: string | null
  extractedResumeText?: string | null
  resumeDownloadUrl?: string | null
  resumeUrl?: string | null
}

export type MessageSenderRole = 'HR' | 'ADMIN' | 'CANDIDATE' | string

export interface ApplicationMessage {
  id: string
  applicationId: string
  senderRole: MessageSenderRole
  senderName?: string | null
  senderEmail?: string | null
  body: string
  /** e.g. 'MESSAGE' | 'INFO_REQUEST' */
  kind?: string | null
  read?: boolean
  readAt?: string | null
  createdAt: string
}

export interface SendMessageRequest {
  body: string
  kind?: 'MESSAGE' | 'INFO_REQUEST'
}

export interface ApplyRequest {
  jobId: string
  coverLetter?: string
  phone?: string
  noticePeriod?: string
  currentCtc?: string
  expectedCtc?: string
}

// ---- Job invitations (AI-suggested talent invited to apply) -------------------

export type InvitationStatus = 'INVITED' | 'VIEWED' | 'APPLIED' | 'DECLINED' | 'EXPIRED'

/** GET /candidate/invitations */
export interface CandidateInvitation extends SalaryFields {
  id: string
  jobId: string
  jobTitle: string
  company?: string | null
  location?: string | null
  score: number
  reasoning?: string | null
  status: InvitationStatus | string
  expiresAt?: string | null
  createdAt: string
}

/** One row of GET /jobs/{id}/invitations -> invitations[] */
export interface HrJobInvitation {
  id: string
  candidateId?: string
  candidateName: string
  email: string
  score: number
  status: InvitationStatus | string
  reasoning?: string | null
  createdAt?: string | null
  expiresAt?: string | null
  viewedAt?: string | null
  appliedAt?: string | null
  declinedAt?: string | null
}

/** GET /jobs/{id}/invitations */
export interface JobInvitationsSummary {
  invited: number
  viewed: number
  applied: number
  declined: number
  expired: number
  /** 0-1 fraction or 0-100 percent, depending on backend; UI normalises. */
  conversionRate: number
  invitations: HrJobInvitation[]
}
