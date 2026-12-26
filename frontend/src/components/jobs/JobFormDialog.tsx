import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import { BadgeIndianRupee, Plus, Sparkles } from 'lucide-react'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Input, Label, Textarea, FieldError, FieldHint } from '@/components/ui/Input'
import { Switch } from '@/components/ui/Switch'
import { useCreateJob, useUpdateJob } from '@/hooks/useJobs'
import { apiErrorMessage } from '@/lib/api'
import { toast } from '@/components/ui/Toaster'
import { RiaAiLabel, ria } from '@/components/ai/Ria'
import { SALARY_CURRENCIES, annualToLpa, lpaToAnnual } from '@/lib/salary'
import type { Job } from '@/types'

const schema = z.object({
  title: z.string().min(2, 'Give the role a title'),
  location: z.string().min(1, 'Required'),
  skills: z.string().min(1, 'Add at least one skill'),
  years_exp: z.coerce.number().int().min(0).max(30),
  seniority: z.string().min(1),
  status: z.enum(['PROCESSING', 'READY', 'CLOSED', 'FAILED']),
  rawJd: z.string().min(30, 'Give Ria enough detail to work with (30+ characters)'),
  candidateThreshold: z.coerce.number().int().min(1).max(200),
  sendRejectionEmails: z.boolean(),
  // Salary package — entered in LPA, converted to annual rupees on submit.
  salaryMinLpa: z.union([z.literal(''), z.coerce.number().min(0).max(1000)]).optional(),
  salaryMaxLpa: z.union([z.literal(''), z.coerce.number().min(0).max(1000)]).optional(),
  salaryCurrency: z.string().min(3).max(3),
  salaryFixed: z.union([z.literal(''), z.coerce.number().min(0).max(100)]).optional(),
  salaryVariable: z.union([z.literal(''), z.coerce.number().min(0).max(100)]).optional(),
  benefits: z.string().max(1000).optional(),
  salaryDisclosed: z.boolean(),
}).superRefine((v, ctx) => {
  const min = v.salaryMinLpa === '' || v.salaryMinLpa == null ? null : Number(v.salaryMinLpa)
  const max = v.salaryMaxLpa === '' || v.salaryMaxLpa == null ? null : Number(v.salaryMaxLpa)
  if (min != null && max != null && max < min) {
    ctx.addIssue({ code: 'custom', path: ['salaryMaxLpa'], message: 'Max CTC must be at least the min CTC' })
  }
  const fixed = v.salaryFixed === '' || v.salaryFixed == null ? null : Number(v.salaryFixed)
  const variable = v.salaryVariable === '' || v.salaryVariable == null ? null : Number(v.salaryVariable)
  if (fixed != null && variable != null && fixed + variable > 100) {
    ctx.addIssue({ code: 'custom', path: ['salaryVariable'], message: 'Fixed + variable cannot exceed 100%' })
  }
})
type FormInput = z.input<typeof schema>
type FormValues = z.output<typeof schema>

const defaults: FormInput = {
  title: '', location: 'Chennai', skills: 'Java, Spring Boot, PostgreSQL', years_exp: 3,
  seniority: 'MID', status: 'READY', rawJd: '', candidateThreshold: 5, sendRejectionEmails: false,
  salaryMinLpa: '', salaryMaxLpa: '', salaryCurrency: 'INR', salaryFixed: '', salaryVariable: '',
  benefits: '', salaryDisclosed: true,
}

export function JobFormDialog({
  editing, open: controlledOpen, onOpenChange, trigger = true,
}: {
  editing?: Job | null
  open?: boolean
  onOpenChange?: (open: boolean) => void
  trigger?: boolean
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = onOpenChange ?? setInternalOpen
  const navigate = useNavigate()
  const createJob = useCreateJob()
  const updateJob = useUpdateJob()
  const busy = createJob.isPending || updateJob.isPending

  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })

  useEffect(() => {
    if (!open) return
    if (editing) {
      reset({
        title: editing.structured?.title ?? '', location: editing.structured?.location ?? '',
        skills: (editing.structured?.skills ?? []).join(', '), years_exp: editing.structured?.years_exp ?? 3,
        seniority: editing.structured?.seniority ?? 'MID', status: editing.status, rawJd: editing.rawJd,
        candidateThreshold: editing.candidateThreshold, sendRejectionEmails: editing.sendRejectionEmails,
        salaryMinLpa: annualToLpa(editing.salaryMin), salaryMaxLpa: annualToLpa(editing.salaryMax),
        salaryCurrency: editing.salaryCurrency || 'INR',
        salaryFixed: editing.salaryFixed ?? '', salaryVariable: editing.salaryVariable ?? '',
        benefits: Array.isArray(editing.benefits) ? editing.benefits.join(', ') : (editing.benefits ?? ''),
        salaryDisclosed: editing.salaryDisclosed !== false,
      })
    } else reset(defaults)
  }, [open, editing, reset])

  const onSubmit = async (values: FormValues) => {
    const numOrNull = (v: number | '' | undefined) => (v === '' || v == null ? null : Number(v))
    const body = {
      rawJd: values.rawJd, candidateThreshold: values.candidateThreshold,
      sendRejectionEmails: values.sendRejectionEmails, status: values.status,
      salaryMin: lpaToAnnual(numOrNull(values.salaryMinLpa)),
      salaryMax: lpaToAnnual(numOrNull(values.salaryMaxLpa)),
      salaryCurrency: values.salaryCurrency || 'INR',
      salaryFixed: numOrNull(values.salaryFixed),
      salaryVariable: numOrNull(values.salaryVariable),
      benefits: values.benefits?.trim() ? values.benefits.trim() : null,
      salaryDisclosed: values.salaryDisclosed,
      structured: {
        title: values.title, location: values.location,
        skills: values.skills.split(',').map((s) => s.trim()).filter(Boolean),
        years_exp: values.years_exp, seniority: values.seniority,
      },
    }
    try {
      if (editing) {
        await updateJob.mutateAsync({ id: editing.id, body })
        toast.success('Job updated — matches re-scored')
      } else {
        const job = await createJob.mutateAsync(body)
        ria.rankingCandidates()
        navigate(`/jobs/${job.id}`)
      }
      setOpen(false)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not save the job'))
    }
  }

  const selectClass = 'flex h-11 w-full rounded-lg border border-border-strong bg-base-raised px-3.5 text-sm text-ink focus-visible:border-accent-500 focus-visible:outline-none'

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      {trigger && !editing && (
        <DialogTrigger asChild>
          <Button icon={<Plus className="h-4 w-4" />}>New job</Button>
        </DialogTrigger>
      )}
      <DialogContent
        open={open}
        title={editing ? 'Edit job' : 'Create a job'}
        description="Ria extracts the JD requirements, compares candidates and prepares an explained shortlist."
        size="lg"
        footer={
          <Button type="submit" form="job-form" className="w-full" loading={busy} icon={<Sparkles className="h-4 w-4" />}>
            {editing ? 'Save changes' : 'Create job — Ria will rank candidates'}
          </Button>
        }
      >
        <form id="job-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <RiaAiLabel>JD extraction & shortlist</RiaAiLabel>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="job-title">Role title</Label>
              <Input id="job-title" placeholder="Senior Backend Engineer" {...register('title')} />
              <FieldError>{errors.title?.message}</FieldError>
            </div>
            <div>
              <Label htmlFor="job-location">Location</Label>
              <Input id="job-location" placeholder="Chennai / Remote — India" {...register('location')} />
              <FieldError>{errors.location?.message}</FieldError>
            </div>
          </div>
          <div>
            <Label htmlFor="job-skills">Core skills (comma-separated)</Label>
            <Input id="job-skills" placeholder="Java, Spring Boot, PostgreSQL, Kafka" {...register('skills')} />
            <FieldError>{errors.skills?.message}</FieldError>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <Label htmlFor="job-exp">Years exp.</Label>
              <Input id="job-exp" type="number" min={0} {...register('years_exp')} />
            </div>
            <div>
              <Label htmlFor="job-seniority">Seniority</Label>
              <select id="job-seniority" className={selectClass} {...register('seniority')}>
                {['JUNIOR', 'MID', 'SENIOR', 'LEAD', 'PRINCIPAL'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="job-status">Status</Label>
              <select id="job-status" className={selectClass} {...register('status')}>
                <option value="READY">Ready / Open</option>
                <option value="PROCESSING">Processing</option>
                <option value="CLOSED">Closed</option>
                <option value="FAILED">Failed</option>
              </select>
            </div>
            <div>
              <Label htmlFor="job-threshold">Shortlist size</Label>
              <Input id="job-threshold" type="number" min={1} {...register('candidateThreshold')} />
            </div>
          </div>
          <div>
            <Label htmlFor="job-jd">Job description</Label>
            <Textarea id="job-jd" rows={6} placeholder="Paste the full JD — responsibilities, must-haves, team context…" {...register('rawJd')} />
            <FieldError>{errors.rawJd?.message}</FieldError>
            <FieldHint>Ria extracts title, skills, experience and seniority from this description.</FieldHint>
          </div>
          <fieldset className="space-y-3 rounded-lg border border-border bg-base-raised px-4 py-4">
            <legend className="flex items-center gap-1.5 px-1 text-sm font-medium text-ink">
              <BadgeIndianRupee className="h-4 w-4 text-accent-500" /> Salary package
            </legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="job-salary-min">Min CTC (LPA)</Label>
                <Input id="job-salary-min" type="number" min={0} step="0.5" placeholder="12" {...register('salaryMinLpa')} />
                <FieldError>{errors.salaryMinLpa?.message}</FieldError>
              </div>
              <div>
                <Label htmlFor="job-salary-max">Max CTC (LPA)</Label>
                <Input id="job-salary-max" type="number" min={0} step="0.5" placeholder="18" {...register('salaryMaxLpa')} />
                <FieldError>{errors.salaryMaxLpa?.message}</FieldError>
              </div>
              <div>
                <Label htmlFor="job-salary-currency">Currency</Label>
                <select id="job-salary-currency" className={selectClass} {...register('salaryCurrency')}>
                  {SALARY_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="job-salary-fixed">Fixed %</Label>
                <Input id="job-salary-fixed" type="number" min={0} max={100} step="1" placeholder="80" {...register('salaryFixed')} />
                <FieldError>{errors.salaryFixed?.message}</FieldError>
              </div>
              <div>
                <Label htmlFor="job-salary-variable">Variable %</Label>
                <Input id="job-salary-variable" type="number" min={0} max={100} step="1" placeholder="20" {...register('salaryVariable')} />
                <FieldError>{errors.salaryVariable?.message}</FieldError>
              </div>
            </div>
            <div>
              <Label htmlFor="job-benefits">Benefits</Label>
              <Input id="job-benefits" placeholder="Health insurance, ESOPs, hybrid work, annual bonus…" {...register('benefits')} />
              <FieldHint>Comma-separated. Shown with the salary wherever the package is disclosed.</FieldHint>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-base px-4 py-3">
              <span className="text-sm text-ink-secondary">
                Disclose salary to candidates
                <span className="block text-xs text-ink-faint">Off = candidates see “Salary not disclosed”; HR still sees the package.</span>
              </span>
              <Switch checked={watch('salaryDisclosed')} onCheckedChange={(v) => setValue('salaryDisclosed', v)} aria-label="Disclose salary to candidates" />
            </label>
          </fieldset>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-base-raised px-4 py-3">
            <span className="text-sm text-ink-secondary">Send rejection emails to non-shortlisted candidates</span>
            <Switch checked={watch('sendRejectionEmails')} onCheckedChange={(v) => setValue('sendRejectionEmails', v)} />
          </label>
        </form>
      </DialogContent>
    </Dialog>
  )
}
