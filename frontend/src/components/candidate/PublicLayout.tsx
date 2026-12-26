import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Briefcase, LayoutDashboard, LogOut, Radar } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { isHrRole, roleHome, useAuthStore } from '@/store/auth'
import { cn } from '@/lib/utils'

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent-600 to-accent-500 shadow-glow">
        <Radar className="h-[18px] w-[18px] text-white" />
      </span>
      {!compact && (
        <span className="font-display text-lg font-semibold leading-none text-ink">
          RecruitFlow <span className="text-accent-700">AI</span>
          <span className="mt-0.5 block font-sans text-[10px] font-medium uppercase tracking-[0.18em] text-ink-faint">Careers</span>
        </span>
      )}
    </span>
  )
}

/** Public careers chrome — no login required, auth-aware header. */
export function PublicLayout() {
  const { role, name, email, logout, isAuthenticated } = useAuthStore()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const authed = isAuthenticated()

  const signOut = () => {
    logout()
    queryClient.clear()
    navigate('/careers')
  }

  return (
    <div className="app-bg flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-base-elevated/90 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 lg:px-10">
          <Link to="/careers" aria-label="RecruitFlow careers home">
            <BrandMark />
          </Link>
          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Public">
            <NavLink
              to="/careers"
              end
              className={({ isActive }) =>
                cn('rounded-lg px-3 py-2 text-sm font-medium transition-colors', isActive ? 'bg-base-raised text-ink' : 'text-ink-tertiary hover:text-ink')
              }
            >
              Open roles
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            {authed ? (
              <>
                <span className="hidden max-w-40 truncate text-sm text-ink-secondary sm:block">{name ?? email}</span>
                <Link to={roleHome(role)}>
                  <Button size="sm">
                    <LayoutDashboard className="h-4 w-4" />
                    <span className="hidden sm:inline">{isHrRole(role) ? 'HR dashboard' : 'My dashboard'}</span>
                    <span className="sm:hidden">Dashboard</span>
                  </Button>
                </Link>
                <button
                  onClick={signOut}
                  className="rounded-lg p-2 text-ink-faint transition-colors hover:bg-danger-bg hover:text-danger"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link to="/candidate/login" className="hidden sm:block">
                  <Button variant="ghost" size="sm">Candidate sign in</Button>
                </Link>
                <Link to="/candidate/signup">
                  <Button size="sm">
                    Create account <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-base-elevated/70">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-6 text-xs text-ink-faint sm:px-6 lg:px-10">
          <span className="flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5" /> RecruitFlow AI — Gemini-powered matching, reviewed by humans.
          </span>
          <span className="ml-auto flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/careers" className="hover:text-accent-700">Open roles</Link>
            <Link to="/candidate/login" className="hover:text-accent-700">Candidate sign in</Link>
            <Link to="/candidate/signup" className="hover:text-accent-700">Create account</Link>
          </span>
        </div>
      </footer>
    </div>
  )
}
