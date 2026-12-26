import { useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { ArrowRight, FileText, Lock, Mail, Radar, Sparkles, TimerReset, UserRound } from 'lucide-react'
import { authApi, apiErrorMessage } from '@/lib/api'
import { roleHome, useAuthStore } from '@/store/auth'
import { CandidateLoginForm } from '@/components/candidate/CandidateAuth'
import { applyAuthResult, useNextPath } from '@/lib/authSession'
import { Input, Label, FieldError, FieldHint } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/Toaster'
import { ThemeToggle } from '@/components/ui/ThemeToggle'

const HIGHLIGHTS = [
  { icon: Sparkles, title: 'Meet Ria, your Recruit Intelligence Agent', text: 'Ria reads your resume, compares you with roles and explains every match — no black box.' },
  { icon: TimerReset, title: 'Live application timeline', text: 'Screening, shortlist, interview, offer — every move, as it happens.' },
  { icon: FileText, title: 'One profile, every role', text: 'Resume and details saved once, reused for each application.' },
]

function CandidateAuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated())
  const role = useAuthStore((s) => s.role)
  const next = useNextPath('')
  if (isAuthenticated) {
    // Already signed in: candidates continue to their destination, HR to theirs.
    return <Navigate to={role === 'CANDIDATE' && next ? next : roleHome(role)} replace />
  }
  return (
    <div className="app-bg relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4 z-20" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute left-1/4 top-1/4 h-96 w-96 animate-blob rounded-full bg-accent-200/50 blur-[110px]" />
        <div className="absolute bottom-1/4 right-1/4 h-96 w-96 animate-blob rounded-full bg-accent-200/50 blur-[110px]" style={{ animationDelay: '5s' }} />
      </div>
      <div className="relative grid w-full max-w-5xl items-center gap-10 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }} className="hidden lg:block">
          <Link to="/careers" className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-600 to-accent-500 shadow-glow-lg">
            <Radar className="h-7 w-7 text-white" />
          </Link>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] text-ink">
            Your next role,<br /><span className="text-accent-700">with receipts.</span>
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-ink-secondary">
            Apply once, then watch your application move through screening, shortlist and interview — in the open.
          </p>
          <div className="mt-9 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title: t, text }) => (
              <div key={t} className="flex gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-500/12 text-accent-700">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium text-ink">{t}</p>
                  <p className="text-sm text-ink-secondary">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <img src="/images/career-hero.svg" alt="Candidate profile and AI job matching" className="mt-9 w-full max-w-lg rounded-[1.75rem] border border-border shadow-[0_28px_70px_-36px_rgba(79,70,229,0.55)]" />
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="mx-auto w-full max-w-md">
          <div className="mb-7 flex flex-col items-center gap-3 text-center lg:hidden">
            <Link to="/careers" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-600 to-accent-500 shadow-glow">
              <Radar className="h-6 w-6 text-white" />
            </Link>
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">RecruitFlow AI</h1>
              <p className="mt-1 text-sm text-ink-secondary">Candidate portal</p>
            </div>
          </div>
          <div className="rounded-[1.75rem] border border-border bg-base-elevated/95 p-6 shadow-[0_32px_80px_-36px_rgba(79,70,229,0.5)] backdrop-blur sm:p-8">
            <h2 className="font-display text-2xl font-semibold text-ink">{title}</h2>
            <p className="mb-6 mt-1 text-sm text-ink-secondary">{subtitle}</p>
            {children}
          </div>
          <p className="mt-5 text-center text-xs text-ink-faint">
            <Link to="/careers" className="hover:text-accent-700">Browse open roles without an account</Link>
          </p>
        </motion.div>
      </div>
    </div>
  )
}

export function CandidateLoginPage() {
  return (
    <CandidateAuthLayout title="Candidate sign in" subtitle="Track applications, manage your profile and resume.">
      <CandidateLoginForm />
    </CandidateAuthLayout>
  )
}

const signupSchema = z
  .object({
    name: z.string().min(2, 'Enter your full name'),
    email: z.string().email('Enter a valid email'),
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string().min(1, 'Repeat your password'),
  })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })
type SignupValues = z.infer<typeof signupSchema>

export function CandidateSignupPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const next = useNextPath('/candidate/profile?welcome=1')
  const [params] = useSearchParams()
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupValues>({ resolver: zodResolver(signupSchema) })

  const finish = (result: Awaited<ReturnType<typeof authApi.registerCandidate>>, welcome: string) => {
    if (!applyAuthResult(result, 'CANDIDATE')) {
      toast.error('That account is not a candidate account')
      return
    }
    queryClient.clear()
toast.success(welcome)
    navigate(next, { replace: true })
  }

  const onSubmit = async (values: SignupValues) => {
    setSubmitting(true)
    try {
      const result = await authApi.registerCandidate({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      })
      finish(result, `Welcome, ${values.name.trim().split(' ')[0]} — account created`)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not create your account'))
    } finally {
      setSubmitting(false)
    }
  }


  const loginHref = params.get('next') ? `/candidate/login?next=${encodeURIComponent(params.get('next')!)}` : '/candidate/login'

  return (
    <CandidateAuthLayout title="Create candidate account" subtitle="Two minutes now, one-click applications after.">
      <div className="space-y-5">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="signup-name">Full name</Label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <Input id="signup-name" autoComplete="name" className="pl-10" placeholder="Your name" {...register('name')} />
            </div>
            <FieldError>{errors.name?.message}</FieldError>
          </div>
          <div>
            <Label htmlFor="signup-email">Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <Input id="signup-email" type="email" autoComplete="email" className="pl-10" placeholder="you@example.com" {...register('email')} />
            </div>
            <FieldError>{errors.email?.message}</FieldError>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="signup-password">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input id="signup-password" type="password" autoComplete="new-password" className="pl-10" placeholder="8+ characters" {...register('password')} />
              </div>
              <FieldError>{errors.password?.message}</FieldError>
            </div>
            <div>
              <Label htmlFor="signup-confirm">Confirm</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input id="signup-confirm" type="password" autoComplete="new-password" className="pl-10" placeholder="Repeat it" {...register('confirm')} />
              </div>
              <FieldError>{errors.confirm?.message}</FieldError>
            </div>
          </div>
          <FieldHint>Next step after signup: complete your profile and add your resume.</FieldHint>
          <Button type="submit" className="w-full" loading={submitting} size="lg">
            {!submitting && (
              <>
                Create account <ArrowRight className="h-4 w-4" />
              </>
            )}
            {submitting && 'Creating account…'}
          </Button>
        </form>


        <p className="text-center text-sm text-ink-secondary">
          Already have an account?{' '}
          <Link to={loginHref} className="font-medium text-accent-700 hover:text-accent-600">
            Sign in
          </Link>
        </p>
      </div>
    </CandidateAuthLayout>
  )
}
