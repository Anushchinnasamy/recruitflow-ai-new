import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Briefcase, Download, KanbanSquare, LayoutDashboard, LogOut, Radar, Sparkles, Users } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { useNotifications } from '@/hooks/useNotifications'
import { MessagesIcon, UnreadBadge } from '@/components/messages/MessageThread'
import { useUnreadMessageCount } from '@/hooks/useMessages'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { ModeBadge } from '@/components/layout/ModeBadge'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, end: true },
  { to: '/jobs', label: 'Jobs', short: 'Jobs', icon: Briefcase },
  { to: '/pipeline', label: 'Pipeline', short: 'Pipeline', icon: KanbanSquare },
  { to: '/matching', label: 'AI Matching', short: 'AI Match', icon: Sparkles },
  { to: '/candidates', label: 'Candidates', short: 'People', icon: Users },
  { to: '/notifications', label: 'Notifications', short: 'Alerts', icon: Bell },
]

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

function useInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  useEffect(() => {
    const handler = (e: Event) => { e.preventDefault(); setDeferred(e as BeforeInstallPromptEvent) }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])
  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    setDeferred(null)
  }
  return { canInstall: !!deferred, install }
}

export function AppShell() {
  const { email, name, role, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: notifications } = useNotifications(undefined, false)
  const unread = notifications?.content.filter((n) => !n.read).length ?? 0
  const { data: unreadMessages } = useUnreadMessageCount()
  const { canInstall, install } = useInstallPrompt()
  const queryClient = useQueryClient()

  const signOut = () => { logout(); queryClient.clear(); navigate('/login') }

  return (
    <div className="app-bg flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r border-border bg-base-deep/80 backdrop-blur-xl lg:flex">
        <div className="flex items-center gap-3 px-6 pb-2 pt-7">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 shadow-glow">
            <Radar className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold leading-none text-ink">RecruitFlow <span className="text-accent-400">AI</span></p>
            <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-ink-faint">Gemini-powered hiring</p>
          </div>
        </div>
        <div className="flex items-center justify-between px-6 py-4"><ModeBadge /><ThemeToggle /></div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Primary">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to} to={to} end={end}
              className={({ isActive }) => cn(
                'group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition-colors',
                isActive ? 'text-ink' : 'text-ink-tertiary hover:bg-base-raised hover:text-ink',
              )}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl border border-border-strong bg-base-raised" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
                  )}
                  {isActive && <span className="absolute left-0 h-5 w-0.5 rounded-full bg-accent-500" />}
                  <Icon className={cn('relative h-[18px] w-[18px]', isActive && 'text-accent-400')} />
                  <span className="relative flex-1">{label}</span>
                  {to === '/notifications' && unread > 0 && (
                    <span className="relative rounded-full bg-accent-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{unread}</span>
                  )}
                </>
              )}
            </NavLink>
          ))}
          <Link
            to="/pipeline#candidate-applications"
            className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium text-ink-tertiary transition-colors hover:bg-base-raised hover:text-ink"
          >
            <MessagesIcon />
            <span className="flex-1">Messages</span>
            <UnreadBadge count={unreadMessages} />
          </Link>
        </nav>

        <div className="space-y-3 border-t border-border p-4">
          {canInstall && (
            <button onClick={install} className="flex w-full items-center gap-2.5 rounded-xl border border-accent-500/30 bg-accent-500/10 px-3.5 py-2.5 text-sm font-medium text-accent-400 transition-colors hover:bg-accent-500/20">
              <Download className="h-4 w-4" /> Install app
            </button>
          )}
          <div className="flex items-center gap-3 rounded-xl px-2 py-1">
            <Avatar name={name ?? email ?? '?'} size={38} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{name ?? email}</p>
              <p className="truncate text-xs text-ink-faint">{email}</p>
            </div>
            <Badge variant={role === 'ADMIN' ? 'accent' : 'neutral'}>{role}</Badge>
            <button onClick={signOut} className="rounded-md p-2 text-ink-faint transition-colors hover:bg-danger-bg hover:text-danger" title="Log out" aria-label="Log out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <p className="px-2 text-[11px] leading-relaxed text-ink-faint">
            Event-driven outbox + cache design, Kafka/Redis-ready.
          </p>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 border-b border-border bg-base-deep/85 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2.5 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent-400 to-accent-600">
              <Radar className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold leading-none text-ink">RecruitFlow <span className="text-accent-400">AI</span></p>
              <p className="mt-0.5 truncate text-[11px] text-ink-faint">{email}</p>
            </div>
            <Link to="/pipeline#candidate-applications" className="rounded-lg p-2 text-ink-tertiary hover:text-accent-600" aria-label={`Messages${unreadMessages ? `, ${unreadMessages} unread` : ''}`}>
              <MessagesIcon />
            </Link>
            <ThemeToggle />
            {canInstall && (
              <button onClick={install} className="rounded-lg border border-accent-500/30 bg-accent-500/10 p-2 text-accent-400" aria-label="Install app">
                <Download className="h-4 w-4" />
              </button>
            )}
            <button onClick={signOut} className="rounded-lg p-2 text-ink-faint hover:text-danger" aria-label="Log out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <div className="px-4 pb-3"><ModeBadge /></div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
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
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-base-deep/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        aria-label="Primary"
      >
        <div className="grid grid-cols-6">
          {NAV.map(({ to, short, icon: Icon, end }) => (
            <NavLink
              key={to} to={to} end={end}
              className={({ isActive }) => cn(
                'relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors',
                isActive ? 'text-accent-400' : 'text-ink-faint',
              )}
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="mobile-nav-active" className="absolute top-0 h-0.5 w-8 rounded-full bg-accent-500" />}
                  <span className="relative">
                    <Icon className="h-5 w-5" />
                    {to === '/notifications' && unread > 0 && (
                      <span className="absolute -right-2 -top-1.5 rounded-full bg-accent-500 px-1 text-[9px] font-bold leading-3 text-white">{unread}</span>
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
