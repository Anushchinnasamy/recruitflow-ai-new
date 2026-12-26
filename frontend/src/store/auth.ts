import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AuthUser, Role } from '@/types'

interface DecodedClaims {
  sub: string
  role: Role
  userId: string
  exp: number
  name?: string
}

interface AuthState {
  token: string | null
  userId: string | null
  email: string | null
  name: string | null
  role: Role | null
  /** Live session. `user` (when the backend returns one) wins over JWT claims,
   *  since the token itself may not carry the display name. */
  setToken: (token: string, user?: AuthUser | null) => void
  setDisplayName: (name: string) => void
  logout: () => void
  isAuthenticated: () => boolean
}

function decodeToken(token: string): DecodedClaims | null {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as DecodedClaims
  } catch {
    return null
  }
}

/** Where each role lands after login, and where wrong-role visits bounce to. */
export function roleHome(role: Role | null): string {
  return role === 'CANDIDATE' ? '/candidate' : '/'
}

export function isHrRole(role: Role | null): boolean {
  return role === 'ADMIN' || role === 'HR'
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      userId: null,
      email: null,
      name: null,
      role: null,
      setToken: (token, user) => {
        const c = decodeToken(token)
        set({
          token,
          userId: user?.id ?? c?.userId ?? null,
          email: user?.email ?? c?.sub ?? null,
          name: user?.name ?? c?.name ?? null,
          role: user?.role ?? c?.role ?? null,
        })
      },
      setDisplayName: (name) => set({ name }),
      logout: () => set({ token: null, userId: null, email: null, name: null, role: null }),
      isAuthenticated: () => {
        const { token } = get()
        if (!token) return false
        const c = decodeToken(token)
        return !!c && c.exp * 1000 > Date.now()
      },
    }),
    {
      name: 'recruitflow-auth',
      onRehydrateStorage: () => (state) => {
        try { localStorage.removeItem('recruitflow-demo-v2') } catch { /* storage blocked */ }
        if (state?.token) {
          const claims = decodeToken(state.token) as (DecodedClaims & { demo?: boolean }) | null
          if (!claims || claims.demo || claims.exp * 1000 <= Date.now()) state.logout()
        }
      },
    },
  ),
)
