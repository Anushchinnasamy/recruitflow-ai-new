import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Briefcase, FileText, LayoutDashboard, LogOut, Radar, Search, UserRound } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { useCandidateApplications } from '@/hooks/useCandidate'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/utils'
import { isActiveStatus } from './utils'
import { RiaActivityCard } from '@/components/ai/Ria'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { ResumeApplicationBanner } from './ResumeApplicationBanner'
import { MessagesIcon, UnreadBadge } from '@/components/messages/MessageThread'
import { useUnreadMessageCount } from '@/hooks/useMessages'
import { unseenInvitationCount, useCandidateInvitations } from '@/hooks/useInvitations'

const NAV = [
  { to: '/candidate', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, end: true },
  { to: '/candidate/jobs', label: 'Browse jobs', short: 'Jobs', icon: Search },
  { to: '/candidate/applications', label: 'My applications', short: 'Applied', icon: FileText },
  { to: '/candidate/profile', label: 'Profile & resume', short: 'Profile', icon: UserRound },
  { to: '/careers', label: 'Public careers', short: 'Careers', icon: Briefcase },
]

export function CandidateShell() {
  const { email, name, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { data: applications } = useCandidateApplications()
  const active = applications?.filter((a) => isActiveStatus(a.status)).length ?? 0
  const { data: unreadMessages } = useUnreadMessageCount()
  const { data: invitations } = useCandidateInvitations()
  const unseenInvitations = unseenInvitationCount(invitations)
  // Combined notification badge: new invitations + unread messages.
  const notificationCount = unseenInvitations + (unreadMessages ?? 0)

  const signOut = () => {
    logout()
    queryClient.clear()
    navigate('/candidate/login')
  }

  return (
    <div className="app-bg flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r border-border bg-base-elevated/90 backdrop-blur-xl lg:flex">
        <div className="flex items-center gap-3 px-6 pb-2 pt-7">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-600 to-accent-500 shadow-glow">
            <Radar className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold leading-none text-ink">
              RecruitFlow <span className="text-accent-700">AI</span>
            </p>
            <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-ink-faint">Candidate portal</p>
          </div>
        </div>

        <div className="px-4 pb-4"><RiaActivityCard /></div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Candidate">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition-colors',
                  isActive ? 'text-ink' : 'text-ink-tertiary hover:bg-base-raised hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="candidate-nav-active"
                      className="absolute inset-0 rounded-xl border border-accent-100 bg-accent-50"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    />
                  )}
                  {isActive && <span className="absolute left-0 h-5 w-0.5 rounded-full bg-accent-500" />}
                  <Icon className={cn('relative h-[18px] w-[18px]', isActive && 'text-accent-700')} />
                  <span className="relative flex-1">{label}</span>
                  {to === '/candidate/applications' && active > 0 && (
                    <span className="relative rounded-full bg-accent-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                      {active}
                    </span>
                  )}
                  {to === '/candidate/jobs' && unseenInvitations > 0 && (
                    <span className="relative rounded-full bg-accent-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white" aria-label={`${unseenInvitations} new job invitations`}>
                      {unseenInvitations}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
          <Link
            to="/candidate/applications"
            className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium text-ink-tertiary transition-colors hover:bg-base-raised hover:text-ink"
          >
            <MessagesIcon />
            <span className="flex-1">Messages</span>
            <UnreadBadge count={unreadMessages} />
          </Link>
        </nav>

        <div className="space-y-3 border-t border-border p-4">
          <div className="flex items-center justify-between px-2">
            <span className="text-xs font-medium text-ink-tertiary">Theme</span>
            <ThemeToggle />
          </div>
          <div className="flex items-center gap-3 rounded-xl px-2 py-1">
            <Avatar name={name ?? email ?? '?'} size={38} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{name ?? email}</p>
              <p className="truncate text-xs text-ink-faint">{email}</p>
            </div>
            <Badge variant="accent">Candidate</Badge>
            <button
              onClick={signOut}
              className="rounded-md p-2 text-ink-faint transition-colors hover:bg-danger-bg hover:text-danger"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-border bg-base-elevated/90 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2.5 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Link to="/candidate" className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent-600 to-accent-500">
              <Radar className="h-4 w-4 text-white" />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold leading-none text-ink">
                RecruitFlow <span className="text-accent-700">AI</span>
              </p>
              <p className="mt-0.5 truncate text-[11px] text-ink-faint">{name ?? email} · Candidate</p>
            </div>
            <Link to={unseenInvitations > 0 ? '/candidate/jobs' : '/candidate/applications'} className="relative rounded-lg p-2 text-ink-tertiary hover:text-accent-700" aria-label={`Notifications${notificationCount ? `, ${notificationCount} new (${unseenInvitations} invitations, ${unreadMessages ?? 0} unread messages)` : ''}`}>
              <Bell className="h-5 w-5" />
              {notificationCount > 0 && (
                <span className="absolute right-0.5 top-0.5 rounded-full bg-accent-500 px-1 text-[9px] font-bold leading-3 text-white">
                  {notificationCount > 99 ? '99+' : notificationCount}
                </span>
              )}
            </Link>
            <ThemeToggle />
            <button onClick={signOut} className="rounded-lg p-2 text-ink-faint hover:text-danger" aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
            <ResumeApplicationBanner appliedJobIds={new Set((applications ?? []).filter((a) => a.status !== 'WITHDRAWN').map((a) => a.jobId))} />
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-base-elevated/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        aria-label="Candidate"
      >
        <div className="grid grid-cols-5">
          {NAV.map(({ to, short, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors',
                  isActive ? 'text-accent-700' : 'text-ink-faint',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="candidate-mobile-nav-active" className="absolute top-0 h-0.5 w-8 rounded-full bg-accent-500" />}
                  <span className="relative">
                    <Icon className="h-5 w-5" />
                    {to === '/candidate/applications' && (!!unreadMessages || active > 0) && (
                      <span className="absolute -right-2 -top-1.5 rounded-full bg-accent-500 px-1 text-[9px] font-bold leading-3 text-white">
                        {unreadMessages || active}
                      </span>
                    )}
                    {to === '/candidate/jobs' && unseenInvitations > 0 && (
                      <span className="absolute -right-2 -top-1.5 rounded-full bg-accent-500 px-1 text-[9px] font-bold leading-3 text-white">
                        {unseenInvitations}
                      </span>
                    )}
                  </span>
                  {short}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
