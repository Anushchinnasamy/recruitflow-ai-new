import { useSearchParams } from 'react-router-dom'
import type { AuthResult } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import type { Role } from '@/types'

/** Safe post-login destination from ?next= (internal paths only). */
export function useNextPath(fallback: string): string {
  const [params] = useSearchParams()
  const next = params.get('next')
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback
}

export function roleFromResult(result: AuthResult): Role | null {
  if (result.user?.role) return result.user.role
  try {
    const payload = result.token.split('.')[1]
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: Role }
    return claims.role ?? null
  } catch {
    return null
  }
}

/** Store a session from an auth result. Returns false if the role is wrong for this portal. */
export function applyAuthResult(result: AuthResult, expected: 'HR' | 'CANDIDATE'): boolean {
  const role = roleFromResult(result)
  if (expected === 'CANDIDATE' && role && role !== 'CANDIDATE') return false
  if (expected === 'HR' && role === 'CANDIDATE') return false
  useAuthStore.getState().setToken(result.token, result.user)
  return true
}
