import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { roleHome, useAuthStore } from '@/store/auth'
import type { Role } from '@/types'

/**
 * Role gate. Unauthenticated visitors go to the persona's login page (with a
 * `next` back-link); authenticated users in the wrong role bounce to their
 * own home — candidates never see HR pages and vice versa.
 */
export function ProtectedRoute({ roles, loginPath = '/login' }: { roles?: Role[]; loginPath?: string }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated())
  const role = useAuthStore((s) => s.role)
  const location = useLocation()

  if (!isAuthenticated) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`${loginPath}?next=${next}`} replace state={{ from: location.pathname }} />
  }
  if (roles && (!role || !roles.includes(role))) {
    return <Navigate to={roleHome(role)} replace />
  }
  return <Outlet />
}
