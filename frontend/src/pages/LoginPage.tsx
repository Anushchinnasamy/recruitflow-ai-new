import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Briefcase, KanbanSquare, Lock, Mail, Radar, Sparkles, UserRound, Users } from 'lucide-react'
import { authApi, apiErrorMessage, HR_WORKSPACE_EMAIL, HR_WORKSPACE_PASSWORD, type AuthResult } from '@/lib/api'
import { roleHome, useAuthStore } from '@/store/auth'
import { CandidateLoginForm, WorkspaceAccessCard } from '@/components/candidate/CandidateAuth'
import { applyAuthResult } from '@/lib/authSession'
import { Input, Label, FieldError } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { toast } from '@/components/ui/Toaster'
import { cn } from '@/lib/utils'

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
})
type FormValues = z.infer<typeof schema>

const HIGHLIGHTS = [
  { icon: Sparkles, title: 'Meet Ria, your Recruit Intelligence Agent', text: 'Ria extracts JD requirements, ranks candidates and explains every score.' },
  { icon: KanbanSquare, title: 'Pipeline that moves', text: 'Drag candidates from Applied to Hired, on desktop or phone.' },
  { icon: Users, title: 'Candidates included', text: 'Public careers page and candidate portal feed straight into your pipeline.' },
]

type Persona = 'HR' | 'CANDIDATE'

export function LoginPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated())
  const role = useAuthStore((s) => s.role)
  const [persona, setPersona] = useState<Persona>(params.get('role') === 'candidate' ? 'CANDIDATE' : 'HR')
  const [submitting, setSubmitting] = useState(false)
  const [workspaceBusy, setWorkspaceBusy] = useState(false)

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: HR_WORKSPACE_EMAIL, password: HR_WORKSPACE_PASSWORD },
  })

  if (isAuthenticated) {
    return <Navigate to={roleHome(role)} replace />
  }

  const switchPersona = (next: Persona) => {
    setPersona(next)
    const nextPath = params.get('next')
    setParams(
      { ...(next === 'CANDIDATE' ? { role: 'candidate' } : {}), ...(nextPath ? { next: nextPath } : {}) },
      { replace: true },
    )
  }

  const finish = (result: AuthResult) => {
    if (!applyAuthResult(result, 'HR')) {
      toast.error('That is a candidate account', {
        description: 'Switch to the Candidate tab, or use the candidate sign-in page.',
      })
      switchPersona('CANDIDATE')
      return
    }
    queryClient.clear()
    toast.success('Welcome back.')
    navigate('/', { replace: true })
  }

  const enterWorkspace = async () => {
    setWorkspaceBusy(true)
    try {
      finish(await authApi.login({ email: HR_WORKSPACE_EMAIL, password: HR_WORKSPACE_PASSWORD }, 'HR'))
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Sign-in failed'))
    } finally {
      setWorkspaceBusy(false)
    }
  }

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true)
    try {
      finish(await authApi.login(values, 'HR'))
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Login failed — check your credentials'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="app-bg relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4 z-20" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute left-1/4 top-1/4 h-96 w-96 animate-blob rounded-full bg-accent-600/12 blur-[110px]" />
        <div className="absolute bottom-1/4 right-1/4 h-96 w-96 animate-blob rounded-full bg-violet/10 blur-[110px]" style={{ animationDelay: '5s' }} />
      </div>

      <div className="relative grid w-full max-w-5xl items-center gap-10 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }} className="hidden lg:block">
          <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 shadow-glow-lg">
            <Radar className="h-7 w-7 text-white" />
          </div>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] text-ink">
            Hire the right people,<br /><span className="text-accent-400">with receipts.</span>
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-ink-secondary">
            RecruitFlow AI ranks every candidate against the role, explains the score, and keeps the whole pipeline honest.
          </p>
          <div className="mt-9 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-500/12 text-accent-400"><Icon className="h-5 w-5" /></span>
                <div>
                  <p className="font-medium text-ink">{title}</p>
                  <p className="text-sm text-ink-secondary">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-9 text-sm text-ink-tertiary">
            Looking for a job instead?{' '}
            <Link to="/careers" className="font-medium text-accent-400 hover:text-accent-300">
              Browse open roles →
            </Link>
          </p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="mx-auto w-full max-w-md">
          <div className="mb-7 flex flex-col items-center gap-3 text-center lg:hidden">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 shadow-glow">
              <Radar className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">RecruitFlow AI</h1>
              <p className="mt-1 text-sm text-ink-secondary">Ria-powered shortlists, reviewed by you.</p>
            </div>
          </div>

          <div className="glass rounded-card border border-border-strong p-6 shadow-glow-lg sm:p-8">
            {/* Persona tabs */}
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-border bg-base-deep/60 p-1" role="tablist" aria-label="Sign in as">
              {([
                ['HR', 'HR / Recruiter', Briefcase],
                ['CANDIDATE', 'Candidate', UserRound],
              ] as Array<[Persona, string, typeof Briefcase]>).map(([value, label, Icon]) => (
                <button
                  key={value}
                  role="tab"
                  aria-selected={persona === value}
                  onClick={() => switchPersona(value)}
                  className={cn(
                    'relative flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    persona === value ? 'text-ink' : 'text-ink-tertiary hover:text-ink',
                  )}
                >
                  {persona === value && (
                    <motion.span
                      layoutId="login-persona-tab"
                      className="absolute inset-0 rounded-lg border border-border-strong bg-base-raised"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <Icon className={cn('relative h-4 w-4', persona === value && 'text-accent-400')} />
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>

            {persona === 'CANDIDATE' ? (
              <>
                <h2 className="font-display text-2xl font-semibold text-ink">Candidate sign in</h2>
                <p className="mb-6 mt-1 text-sm text-ink-secondary">Track applications and manage your profile.</p>
                <CandidateLoginForm />
              </>
            ) : (
              <>
                <h2 className="font-display text-2xl font-semibold text-ink">HR sign in</h2>
                <p className="mb-6 mt-1 text-sm text-ink-secondary">Sign in to your recruiting workspace.</p>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div>
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                      <Input id="email" type="email" autoComplete="email" className="pl-10" placeholder="you@company.com" {...register('email')} />
                    </div>
                    <FieldError>{errors.email?.message}</FieldError>
                  </div>
                  <div>
                    <Label htmlFor="password">Password</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                      <Input id="password" type="password" autoComplete="current-password" className="pl-10" placeholder="••••••••" {...register('password')} />
                    </div>
                    <FieldError>{errors.password?.message}</FieldError>
                  </div>
                  <Button type="submit" className="w-full" loading={submitting} size="lg">
                    {!submitting && <>Sign in as HR <ArrowRight className="h-4 w-4" /></>}
                    {submitting && 'Signing in…'}
                  </Button>
                </form>
                <div className="mt-5">
                  <WorkspaceAccessCard onEnter={enterWorkspace} busy={workspaceBusy} />
                </div>
                <p className="mt-5 text-center text-xs text-ink-faint">
                  Job seeker?{' '}
                  <Link to="/candidate/login" className="font-medium text-ink-secondary hover:text-accent-400">Candidate sign-in</Link>
                  {' · '}
                  <Link to="/candidate/signup" className="font-medium text-ink-secondary hover:text-accent-400">Create account</Link>
                  {' · '}
                  <Link to="/careers" className="font-medium text-ink-secondary hover:text-accent-400">Open roles</Link>
                </p>
              </>
            )}
          </div>
          <p className="mt-5 text-center text-xs text-ink-faint">
            Installable PWA · Event-driven outbox + cache design, Kafka/Redis-ready
          </p>
        </motion.div>
      </div>
    </div>
  )
}
