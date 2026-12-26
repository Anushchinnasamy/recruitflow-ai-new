import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ArrowRight, Briefcase, Lock, Mail, Sparkles } from 'lucide-react'
import {
  authApi,
  apiErrorMessage,
  HR_WORKSPACE_EMAIL,
  HR_WORKSPACE_PASSWORD,
  type AuthResult,
} from '@/lib/api'
import { Input, Label, FieldError } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { applyAuthResult, useNextPath } from '@/lib/authSession'
import { toast } from '@/components/ui/Toaster'

export function WorkspaceAccessCard({
  onEnter,
  busy,
}: {
  onEnter: () => void
  busy?: boolean
}) {
  const email = HR_WORKSPACE_EMAIL
  const password = HR_WORKSPACE_PASSWORD
  return (
    <div className="rounded-card border border-accent-500/25 bg-accent-500/5 p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-700">
        <Sparkles className="h-3.5 w-3.5" /> HR workspace — one click
      </p>
      <p className="mt-2 break-all text-sm text-ink-secondary">
        <span className="font-medium text-ink">{email}</span>
        <span className="text-ink-faint"> / </span>
        <span className="font-medium text-ink">{password}</span>
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-tertiary">
        Full recruiting workspace — jobs, AI matching, pipeline and candidate applications.
      </p>
      <Button type="button" variant="secondary" className="mt-3 w-full" loading={busy} onClick={onEnter}>
        {!busy && (
          <>
            <Briefcase className="h-4 w-4 text-accent-700" />
            Enter HR workspace
          </>
        )}
        {busy && 'Signing in…'}
      </Button>
    </div>
  )
}

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
})
type LoginValues = z.infer<typeof loginSchema>

export function CandidateLoginForm() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const next = useNextPath('/candidate')
  const [params] = useSearchParams()
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  })

  const finish = (result: AuthResult) => {
    if (!applyAuthResult(result, 'CANDIDATE')) {
      toast.error('That account cannot sign in here', { description: 'Use a candidate account for this portal.' })
      return
    }
    queryClient.clear()
    toast.success('Welcome back.')
    navigate(next, { replace: true })
  }

  const onSubmit = async (values: LoginValues) => {
    setSubmitting(true)
    try {
      finish(await authApi.login(values, 'CANDIDATE'))
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Login failed — check your credentials'))
    } finally {
      setSubmitting(false)
    }
  }


  const signupHref = params.get('next') ? `/candidate/signup?next=${encodeURIComponent(params.get('next')!)}` : '/candidate/signup'

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <Label htmlFor="candidate-email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <Input id="candidate-email" type="email" autoComplete="email" className="pl-10" placeholder="you@example.com" {...register('email')} />
          </div>
          <FieldError>{errors.email?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="candidate-password">Password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <Input id="candidate-password" type="password" autoComplete="current-password" className="pl-10" placeholder="••••••••" {...register('password')} />
          </div>
          <FieldError>{errors.password?.message}</FieldError>
        </div>
        <Button type="submit" className="w-full" loading={submitting} size="lg">
          {!submitting && (
            <>
              Sign in as candidate <ArrowRight className="h-4 w-4" />
            </>
          )}
          {submitting && 'Signing in…'}
        </Button>
      </form>


      <p className="text-center text-sm text-ink-secondary">
        New here?{' '}
        <Link to={signupHref} className="font-medium text-accent-700 hover:text-accent-600">
          Create a candidate account
        </Link>
      </p>
      <p className="text-center text-xs text-ink-faint">
        <Link to="/careers" className="font-medium text-ink-secondary hover:text-accent-700">
          Browse open roles
        </Link>
      </p>
    </div>
  )
}
