import axios, { AxiosError } from 'axios'
import { useAuthStore } from '@/store/auth'
import { useModeStore, type AiProvider } from '@/store/mode'
import { extractResumeProfile, extractResumeText, mergeResumeExtractions } from '@/lib/resume'
import type {
  Analytics, Application, ApplicationDetail, ApplicationMessage, ApplicationStatus, ApplyRequest, AuditEntry, AwaitingEnrichment, AuthUser,
  Candidate, CandidateInvitation, CandidateProfile, CandidateRegisterRequest, CreateJobRequest,
  DecisionRequest, DecisionResponse, EnrichmentApprovalResponse, Job, LoginRequest, LoginResponse,
  JobInvitationsSummary, Match, Notification, PagedResult, PipelineEntry, PipelineStage, RegisterRequest, Role, SearchMatch, SendMessageRequest,
  SearchRequest, UpdateCandidateProfileRequest, UpdateJobRequest, User,
} from '@/types'

/**
 * Backend-only API layer. Every call goes to the API gateway
 * (VITE_API_URL, default http://localhost:9080). There is no local/demo
 * data fallback: if the backend is unavailable the call fails and the UI
 * shows a clear backend-unavailable message with retry. The only browser
 * storage used by the app is the auth token, theme preference and the
 * in-progress application draft.
 * AI matching is Gemini-powered server-side — the key lives only in the
 * backend environment. When no key is configured the backend scorer is
 * used and labelled "AI matching".
 */
export const API_URL = import.meta.env.VITE_API_URL ?? import.meta.env.VITE_GATEWAY_URL ?? 'http://localhost:9080'
export const GATEWAY_URL = API_URL
/** HR workspace account seeded in the backend DB by AdminBootstrap. */
export const HR_WORKSPACE_EMAIL = 'demo@recruitflow.ai'
export const HR_WORKSPACE_PASSWORD = 'demo1234'

export const http = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: { 'Cache-Control': 'no-store' },
})

http.interceptors.request.use((config) => {
  const { token } = useAuthStore.getState()
  const isPublic = config.url?.startsWith('/careers') || config.url?.startsWith('/auth/')
  if (token && !isPublic) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

export function isBackendUnavailable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false
  if (!error.response) return true // network error / timeout / gateway down
  return [502, 503, 504].includes(error.response.status)
}

http.interceptors.response.use(
  (response) => {
    const provider = (response.headers?.['x-ai-provider'] as string | undefined)?.toUpperCase()
    useModeStore.getState().setMode('live', provider === 'LOCAL_FALLBACK' || provider === 'LOCAL' ? 'LOCAL_FALLBACK' : provider ? 'GEMINI' : undefined)
    return response
  },
  (error: AxiosError) => {
    if (isBackendUnavailable(error)) useModeStore.getState().setMode('offline')
    if (error.response?.status === 401) {
      const wasCandidate = useAuthStore.getState().role === 'CANDIDATE'
        || window.location.pathname.startsWith('/candidate')
      useAuthStore.getState().logout()
      const path = window.location.pathname
      const onAuthOrPublic = path === '/login' || path.startsWith('/candidate/login')
        || path.startsWith('/candidate/signup') || path.startsWith('/careers')
      if (!onAuthOrPublic) window.location.href = wasCandidate ? '/candidate/login' : '/login'
    }
    return Promise.reject(error)
  },
)

export function apiErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (isBackendUnavailable(error)) {
    return `Backend unavailable — start the RecruitFlow backend (gateway ${API_URL}) and try again.`
  }
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as { message?: string } | undefined
    if (body?.message) return body.message
  }
  if (error instanceof Error) return error.message
  return fallback
}

export function aiProviderLabel(provider?: string | null): string {
  if (provider === 'LOCAL_FALLBACK' || provider === 'LOCAL') return 'AI matching'
  return 'Gemini-powered'
}
export type { AiProvider }

// ---- Auth -------------------------------------------------------------------

export type AuthResult = LoginResponse

export const authApi = {
  /** Backend sign-in only. Role separation is enforced by applyAuthResult. */
  login: async (body: LoginRequest, _roleHint: 'HR' | 'CANDIDATE' = 'HR'): Promise<AuthResult> => {
    const r = await http.post<LoginResponse>('/auth/login', { email: body.email.trim().toLowerCase(), password: body.password })
    return r.data
  },
  registerCandidate: async (body: CandidateRegisterRequest): Promise<AuthResult> => {
    const r = await http.post<LoginResponse>('/auth/candidate/register', body)
    return r.data
  },
  register: (body: RegisterRequest) => http.post<User>('/auth/register', body).then((r) => r.data),
  users: () => http.get<User[]>('/users').then((r) => r.data),
}

// ---- Jobs -------------------------------------------------------------------
export const jobsApi = {
  list: (page = 0, size = 100) =>
    http.get<PagedResult<Job>>('/jobs', { params: { page, size } }).then((r) => r.data),
  get: (id: string) => http.get<Job>(`/jobs/${id}`).then((r) => r.data),
  create: (body: CreateJobRequest) =>
    http.post<Job>('/jobs', body, { timeout: 60000 }).then((r) => r.data),
  update: (id: string, body: UpdateJobRequest) =>
    http.put<Job>(`/jobs/${id}`, body).then((r) => r.data),
  remove: (id: string) => http.delete(`/jobs/${id}`).then(() => undefined),
  audit: (jobId: string, page = 0, size = 50) =>
    http.get<PagedResult<AuditEntry>>(`/jobs/${jobId}/audit`, { params: { page, size } }).then((r) => r.data),
  retryRanking: (jobId: string) =>
    http.post<Job>(`/jobs/${jobId}/retry-ranking`).then((r) => r.data),
}

// ---- Candidates ---------------------------------------------------------------
export const candidatesApi = {
  list: () => http.get<Candidate[]>('/candidates').then((r) => r.data),
  get: (id: string) => http.get<Candidate>(`/candidates/${id}`).then((r) => r.data),
}

// ---- Matching (Gemini server-side; backend scorer labelled "AI matching") ----
export const matchingApi = {
  search: (body: SearchRequest) =>
    http.post<SearchMatch[]>('/search', body).then((r) => r.data),
  matches: (jobId: string, page = 0, size = 50) =>
    http.get<PagedResult<Match>>(`/jobs/${jobId}/matches`, { params: { page, size } }).then((r) => r.data),
  exceptions: (jobId: string, page = 0, size = 50) =>
    http.get<PagedResult<Match>>(`/jobs/${jobId}/exceptions`, { params: { page, size } }).then((r) => r.data),
  match: (matchId: string) => http.get<Match>(`/matches/${matchId}`).then((r) => r.data),
  awaitingEnrichment: (jobId: string) =>
    http.get<AwaitingEnrichment>(`/jobs/${jobId}/awaiting-enrichment`).then((r) => r.data),
}

// ---- Workflow -----------------------------------------------------------------
export const workflowApi = {
  approve: (matchId: string, body: DecisionRequest = {}) =>
    http.post<DecisionResponse>(`/matches/${matchId}/approve`, body).then((r) => r.data),
  reject: (matchId: string, body: DecisionRequest = {}) =>
    http.post<DecisionResponse>(`/matches/${matchId}/reject`, body).then((r) => r.data),
  requestInfo: (matchId: string, body: DecisionRequest) =>
    http.post<DecisionResponse>(`/matches/${matchId}/request-info`, body).then((r) => r.data),
  approveEnrichment: (jobId: string) =>
    http.post<EnrichmentApprovalResponse>(`/jobs/${jobId}/enrichment/approve`).then((r) => r.data),
  declineEnrichment: (jobId: string) =>
    http.post<EnrichmentApprovalResponse>(`/jobs/${jobId}/enrichment/decline`).then((r) => r.data),
}

// ---- Notifications --------------------------------------------------------------
export const notificationsApi = {
  list: (jobId?: string, page = 0, size = 30) =>
    http.get<PagedResult<Notification>>('/notifications', { params: { jobId, page, size } }).then((r) => r.data),
  markAllRead: () => http.post('/notifications/read-all').then(() => undefined),
  markRead: (id: string) => http.post(`/notifications/${id}/read`).then(() => undefined),
}

// ---- Pipeline & analytics ---------------------------------------------------------
export const pipelineApi = {
  list: () => http.get<PipelineEntry[]>('/pipeline').then((r) => r.data),
  move: (entryId: string, stage: PipelineStage) =>
    http.patch<PipelineEntry>(`/pipeline/${entryId}`, { stage }).then((r) => r.data),
}

export const analyticsApi = {
  get: () => http.get<Analytics>('/analytics').then((r) => r.data),
}

// ---- Public careers (no login) ------------------------------------------------

export const careersApi = {
  list: (q = '', location = '') =>
    http.get<Job[]>('/careers/jobs', { params: { q: q || undefined, location: location || undefined } }).then((r) => r.data),
  get: (id: string) => http.get<Job>(`/careers/jobs/${id}`).then((r) => r.data),
}

// ---- Candidate portal -----------------------------------------------------------

export const candidateApi = {
  profile: () => http.get<CandidateProfile>('/candidate/profile').then((r) => r.data),
  updateProfile: (body: UpdateCandidateProfileRequest) => {
    const { email } = useAuthStore.getState()
    return http.put<CandidateProfile>('/candidate/profile', { ...body, email: body.email ?? email ?? undefined }).then((r) => r.data)
  },
  uploadResume: async (file: File) => {
    // Parse in the browser first (PDF/DOCX/TXT), then upload to the backend
    // and merge both extractions. If the backend is down this throws — the
    // resume is never saved locally as a substitute.
    const resumeText = await extractResumeText(file)
    const local = extractResumeProfile(resumeText)
    const form = new FormData()
    form.append('file', file)
    const profile = await http.post<CandidateProfile>('/candidate/resume', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    }).then((r) => r.data)
    const merged = mergeResumeExtractions(local, {
      name: profile.name, email: profile.email, phone: profile.phone, location: profile.location,
      currentRole: profile.currentRole, yearsExp: profile.yearsExp, skills: profile.skills ?? [],
      summary: profile.summary, linkedin: profile.linkedin, github: profile.github,
      education: profile.education ?? [], companies: profile.companies ?? [],
    }, profile.aiProvider)
    return {
      ...profile,
      name: merged.name || profile.name, email: merged.email || profile.email,
      phone: merged.phone, location: merged.location, currentRole: merged.currentRole,
      yearsExp: merged.yearsExp, skills: merged.skills, summary: merged.summary,
      linkedin: merged.linkedin, github: merged.github,
      education: merged.education, companies: merged.companies, extraction: merged,
    }
  },
  deleteResume: () => http.delete<CandidateProfile>('/candidate/resume').then((r) => r.data),
  applications: () => http.get<Array<Application & Raw>>('/candidate/applications').then((r) => r.data.map(normalizeApplication)),
  apply: (body: ApplyRequest) =>
    http.post<Application>('/candidate/applications', body, { timeout: 60000 }).then((r) => r.data),
  withdraw: (id: string) =>
    http.post<Application>(`/candidate/applications/${id}/withdraw`).then((r) => r.data),
}


// ---- Job invitations ------------------------------------------------------------
// Candidate: GET /candidate/invitations, POST /candidate/invitations/{id}/viewed|decline
// HR:        GET /jobs/{id}/invitations -> conversion stats + invitation rows

export const invitationsApi = {
  candidateList: () =>
    http.get<CandidateInvitation[] | { content: CandidateInvitation[] }>('/candidate/invitations')
      .then((r) => (Array.isArray(r.data) ? r.data : (r.data?.content ?? []))),
  markViewed: (id: string) =>
    http.post<CandidateInvitation>(`/candidate/invitations/${id}/viewed`).then((r) => r.data),
  decline: (id: string) =>
    http.post<CandidateInvitation>(`/candidate/invitations/${id}/decline`).then((r) => r.data),
  forJob: (jobId: string) =>
    http.get<JobInvitationsSummary>(`/jobs/${jobId}/invitations`).then((r) => ({
      invited: r.data?.invited ?? 0,
      viewed: r.data?.viewed ?? 0,
      applied: r.data?.applied ?? 0,
      declined: r.data?.declined ?? 0,
      expired: r.data?.expired ?? 0,
      conversionRate: r.data?.conversionRate ?? 0,
      invitations: Array.isArray(r.data?.invitations) ? r.data.invitations : [],
    })),
}

// ---- Application detail / viewed / messaging --------------------------------
// Assumed backend contract:
//   POST /applications/{id}/viewed          HR opened the application
//   GET  /applications/{id}                 full detail (resume text, skills, match)
//   GET  /applications/{id}/messages        thread for this application
//   POST /applications/{id}/messages        { body, kind? } send / reply / request info
//   POST /applications/{id}/messages/read   mark thread read for the caller
//   GET  /messages/unread-count             { count } for the caller
// Field-name aliases are normalised here so the UI has one shape to render.

type Raw = Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

export function normalizeApplication<T extends Application>(raw: T & Raw): T {
  const viewedAt = str(raw.viewedAt) ?? str(raw.firstViewedAt) ?? str(raw.lastViewedAt) ?? str(raw.hrViewedAt)
  return {
    ...raw,
    viewedAt,
    firstViewedAt: str(raw.firstViewedAt) ?? viewedAt,
    lastViewedAt: str(raw.lastViewedAt) ?? viewedAt,
    viewedBy: str(raw.viewedBy) ?? str(raw.viewedByName),
    unreadMessageCount:
      typeof raw.unreadMessageCount === 'number' ? raw.unreadMessageCount
      : typeof raw.unreadMessages === 'number' ? raw.unreadMessages : undefined,
    timeline: Array.isArray(raw.timeline) ? raw.timeline : [],
    concerns: Array.isArray(raw.concerns) ? raw.concerns : [],
  }
}

export function normalizeApplicationDetail(raw: ApplicationDetail & Raw): ApplicationDetail {
  const base = normalizeApplication(raw)
  const resume = (raw.resume ?? {}) as Raw
  const candidate = (raw.candidate ?? {}) as Raw
  const profile = (raw.candidateProfile ?? candidate.profile ?? {}) as Raw
  const match = (raw.skillsMatch ?? raw.skillMatch ?? {}) as Raw
  const matched = strList(raw.matchedSkills).length ? strList(raw.matchedSkills)
    : strList(match.matchedSkills).length ? strList(match.matchedSkills) : strList(match.matched)
  const missing = strList(raw.missingSkills).length ? strList(raw.missingSkills)
    : strList(match.missingSkills).length ? strList(match.missingSkills) : strList(match.missing)
  return {
    ...base,
    summary: str(raw.summary) ?? str(profile.summary) ?? str(candidate.summary),
    currentRole: str(raw.currentRole) ?? str(profile.currentRole) ?? str(candidate.currentRole),
    location: str(raw.location) ?? str(profile.location) ?? str(candidate.location),
    yearsExp: typeof raw.yearsExp === 'number' ? raw.yearsExp
      : typeof profile.yearsExp === 'number' ? profile.yearsExp : null,
    linkedin: str(raw.linkedin) ?? str(profile.linkedin),
    github: str(raw.github) ?? str(profile.github),
    education: strList(raw.education).length ? strList(raw.education) : strList(profile.education),
    companies: strList(raw.companies).length ? strList(raw.companies) : strList(profile.companies),
    skills: strList(raw.skills).length ? strList(raw.skills)
      : strList(raw.candidateSkills).length ? strList(raw.candidateSkills) : strList(profile.skills),
    candidateSkills: strList(raw.candidateSkills),
    jobSkills: strList(raw.jobSkills).length ? strList(raw.jobSkills) : strList(raw.requiredSkills),
    matchedSkills: matched,
    missingSkills: missing,
    skillsMatch: {
      matched, missing,
      score: typeof match.score === 'number' ? match.score : base.matchScore,
      reasoning: str(match.reasoning) ?? base.reasoning,
    },
    resumeText:
      str(raw.resumeText) ?? str(raw.extractedResumeText) ?? str(raw.resumeExtractedText)
      ?? str(raw.extractedText) ?? str(resume.text) ?? str(resume.extractedText),
    extractedResumeText: str(raw.extractedResumeText) ?? str(raw.resumeText),
    resumeFileName: base.resumeFileName ?? str(resume.fileName) ?? str(raw.resumeFilename),
    resumeDownloadUrl:
      str(raw.resumeDownloadUrl) ?? str(raw.resumeUrl) ?? str(resume.downloadUrl) ?? str(resume.url),
    reasoning: base.reasoning ?? str(match.reasoning),
  }
}

export function normalizeMessage(raw: Raw, applicationId: string): ApplicationMessage {
  return {
    id: String(raw.id ?? ''),
    applicationId: String(raw.applicationId ?? applicationId),
    senderRole: String(raw.senderRole ?? raw.senderType ?? raw.fromRole ?? ''),
    senderName: str(raw.senderName) ?? str(raw.fromName),
    senderEmail: str(raw.senderEmail) ?? str(raw.fromEmail),
    body: String(raw.body ?? raw.message ?? raw.content ?? raw.text ?? ''),
    kind: str(raw.kind) ?? str(raw.type),
    read: typeof raw.read === 'boolean' ? raw.read : raw.readAt != null,
    readAt: str(raw.readAt),
    createdAt: String(raw.createdAt ?? raw.sentAt ?? new Date().toISOString()),
  }
}

const appBase = (id: string) => useAuthStore.getState().role === 'CANDIDATE' ? `/candidate/applications/${id}` : `/applications/${id}`

export const applicationsApi = {
  get: (id: string) =>
    http.get<ApplicationDetail & Raw>(appBase(id)).then((r) => normalizeApplicationDetail(r.data)),
  /** HR opened the application — candidate sees "Application viewed" on their timeline. */
  markViewed: (id: string) =>
    http.post<Application & Raw>(`/applications/${id}/viewed`).then((r) =>
      r.data && typeof r.data === 'object' && 'id' in r.data ? normalizeApplication(r.data) : null),
  messages: (id: string) =>
    http.get<Raw[] | { content: Raw[] }>(`${appBase(id)}/messages`).then((r) => {
      const list = Array.isArray(r.data) ? r.data : (r.data?.content ?? [])
      return list.map((m) => normalizeMessage(m, id))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    }),
  sendMessage: (id: string, body: SendMessageRequest) =>
    http.post<Raw>(`${appBase(id)}/messages`, { body: body.body, message: body.body, kind: body.kind ?? 'MESSAGE', type: body.kind ?? 'MESSAGE' })
      .then((r) => normalizeMessage(r.data ?? {}, id)),
  markMessagesRead: (id: string) =>
    http.post(`${appBase(id)}/messages/read`).then(() => undefined),
}

export const messagesApi = {
  unreadCount: () =>
    http.get<{ count?: number; unreadCount?: number; total?: number } | number>(useAuthStore.getState().role === 'CANDIDATE' ? '/candidate/messages/unread-count' : '/applications/messages/unread-count')
      .then((r) => (typeof r.data === 'number' ? r.data : (r.data?.count ?? r.data?.unreadCount ?? r.data?.total ?? 0))),
}

// ---- HR view of candidate applications ------------------------------------------

export const hrApplicationsApi = {
  list: (jobId?: string) =>
    http.get<Array<Application & Raw>>('/applications', { params: { jobId } }).then((r) => r.data.map(normalizeApplication)),
  get: applicationsApi.get,
  markViewed: applicationsApi.markViewed,
  updateStatus: (id: string, status: ApplicationStatus, note?: string) =>
    http.patch<Application>(`/applications/${id}/status`, { status, note }).then((r) => r.data),
}

export type { AuthUser, Role }
