import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { CandidateShell } from '@/components/candidate/CandidateShell'
import { PublicLayout } from '@/components/candidate/PublicLayout'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const JobsPage = lazy(() => import('@/pages/JobsPage').then((m) => ({ default: m.JobsPage })))
const JobDetailPage = lazy(() => import('@/pages/JobDetailPage').then((m) => ({ default: m.JobDetailPage })))
const CandidatesPage = lazy(() => import('@/pages/CandidatesPage').then((m) => ({ default: m.CandidatesPage })))
const PipelinePage = lazy(() => import('@/pages/PipelinePage').then((m) => ({ default: m.PipelinePage })))
const MatchingPage = lazy(() => import('@/pages/MatchingPage').then((m) => ({ default: m.MatchingPage })))
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })))

const CareersPage = lazy(() => import('@/pages/careers/CareersPage').then((m) => ({ default: m.CareersPage })))
const CareerJobDetailPage = lazy(() =>
  import('@/pages/careers/CareerJobDetailPage').then((m) => ({ default: m.CareerJobDetailPage })),
)
const CandidateLoginPage = lazy(() =>
  import('@/pages/candidate/CandidateAuthPages').then((m) => ({ default: m.CandidateLoginPage })),
)
const CandidateSignupPage = lazy(() =>
  import('@/pages/candidate/CandidateAuthPages').then((m) => ({ default: m.CandidateSignupPage })),
)
const CandidateDashboardPage = lazy(() =>
  import('@/pages/candidate/CandidateDashboardPage').then((m) => ({ default: m.CandidateDashboardPage })),
)
const CandidateJobsPage = lazy(() =>
  import('@/pages/candidate/CandidateJobsPage').then((m) => ({ default: m.CandidateJobsPage })),
)
const CandidateApplicationsPage = lazy(() =>
  import('@/pages/candidate/CandidateApplicationsPage').then((m) => ({ default: m.CandidateApplicationsPage })),
)
const CandidateProfilePage = lazy(() =>
  import('@/pages/candidate/CandidateProfilePage').then((m) => ({ default: m.CandidateProfilePage })),
)

function PageFallback() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-8 sm:px-6 lg:px-10" aria-label="Loading page">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-base-elevated" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-card bg-base-elevated" />
        ))}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Auth — unified HR/candidate tabs, plus dedicated candidate pages */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/candidate/login" element={<CandidateLoginPage />} />
        <Route path="/candidate/signup" element={<CandidateSignupPage />} />
        <Route path="/signup" element={<Navigate to="/candidate/signup" replace />} />

        {/* Public careers — no login required */}
        <Route element={<PublicLayout />}>
          <Route path="/careers" element={<CareersPage />} />
          <Route path="/careers/:jobId" element={<CareerJobDetailPage />} />
        </Route>

        {/* Candidate portal — CANDIDATE only; HR bounces to the HR dashboard */}
        <Route element={<ProtectedRoute roles={['CANDIDATE']} loginPath="/candidate/login" />}>
          <Route element={<CandidateShell />}>
            <Route path="/candidate" element={<CandidateDashboardPage />} />
            <Route path="/candidate/jobs" element={<CandidateJobsPage />} />
            <Route path="/candidate/applications" element={<CandidateApplicationsPage />} />
            <Route path="/candidate/profile" element={<CandidateProfilePage />} />
          </Route>
        </Route>

        {/* HR workspace — ADMIN/HR only; candidates bounce to their portal */}
        <Route element={<ProtectedRoute roles={['ADMIN', 'HR']} loginPath="/login" />}>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/jobs" element={<JobsPage />} />
            <Route path="/jobs/:jobId" element={<JobDetailPage />} />
            <Route path="/pipeline" element={<PipelinePage />} />
            <Route path="/matching" element={<MatchingPage />} />
            <Route path="/candidates" element={<CandidatesPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
          </Route>
        </Route>

        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
    </Suspense>
  )
}
