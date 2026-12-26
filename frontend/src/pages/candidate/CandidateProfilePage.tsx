import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BellRing, CheckCircle2, Code2, FileText, Globe, Mail, MapPin, PartyPopper, Phone, Save, Trash2, UploadCloud, WandSparkles,
} from 'lucide-react'
import { useCandidateProfile, useDeleteResume, useUpdateCandidateProfile, useUploadResume } from '@/hooks/useCandidate'
import { RESUME_ACCEPT, profileCompleteness, profileReadiness, validateResumeFile } from '@/components/candidate/utils'
import { SkillCombobox } from '@/components/candidate/SkillCombobox'
import { CandidateLoadingState } from '@/components/candidate/LoadingState'
import { RiaAiLabel, RiaAvatar, ria } from '@/components/ai/Ria'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input, Label, Textarea, FieldHint } from '@/components/ui/Input'
import { Switch } from '@/components/ui/Switch'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { cn, formatRelativeTime } from '@/lib/utils'

interface FormState {
  name: string
  phone: string
  location: string
  currentRole: string
  yearsExp: string
  skills: string[]
  summary: string
  linkedin: string
  github: string
  jobAlertsOptIn: boolean
}

const EMPTY: FormState = {
  name: '', phone: '', location: '', currentRole: '', yearsExp: '',
  skills: [], summary: '', linkedin: '', github: '', jobAlertsOptIn: false,
}

export function CandidateProfilePage() {
  const [params] = useSearchParams()
  const { data: profile, isLoading, isError, error, refetch } = useCandidateProfile()
  const update = useUpdateCandidateProfile()
  const uploadResume = useUploadResume()
  const deleteResume = useDeleteResume()
  const accountName = useAuthStore((s) => s.name)
  const accountEmail = useAuthStore((s) => s.email)
  const fileRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState<FormState>(EMPTY)
  const [resumePreview, setResumePreview] = useState<import('@/types').CandidateProfile | null>(null)
  const [previewReviewed, setPreviewReviewed] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDeleteResume, setConfirmDeleteResume] = useState(false)

  useEffect(() => {
    if (profile && !dirty) {
      setForm({
        name: profile.name,
        phone: profile.phone ?? '',
        location: profile.location ?? '',
        currentRole: profile.currentRole ?? '',
        yearsExp: profile.yearsExp != null ? String(profile.yearsExp) : '',
        skills: profile.skills,
        summary: profile.summary ?? '',
        linkedin: profile.linkedin ?? '',
        github: profile.github ?? '',
        jobAlertsOptIn: profile.jobAlertsOptIn ?? false,
      })
    }
  }, [profile, dirty])

  useEffect(() => {
    if (params.get('focus') === 'resume') {
      window.setTimeout(() => document.getElementById('resume-autofill')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250)
    }
  }, [params])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setDirty(true)
  }

  const save = async () => {
    setFormError(null)
    if (form.name.trim().length < 2) return setFormError('Enter your full name.')
    const years = form.yearsExp.trim() === '' ? null : Number(form.yearsExp)
    if (years != null && (Number.isNaN(years) || years < 0 || years > 60)) {
      return setFormError('Years of experience must be between 0 and 60.')
    }
    for (const [label, url] of [['LinkedIn', form.linkedin], ['GitHub', form.github]] as const) {
      if (url.trim() && !/^https?:\/\//i.test(url.trim())) {
        return setFormError(`${label} link should start with https://`)
      }
    }
    try {
      await update.mutateAsync({
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        location: form.location.trim() || null,
        currentRole: form.currentRole.trim() || null,
        yearsExp: years,
        skills: form.skills,
        summary: form.summary.trim() || null,
        linkedin: form.linkedin.trim() || null,
        github: form.github.trim() || null,
        jobAlertsOptIn: form.jobAlertsOptIn,
      })
      // Profile/resume name is separate — never overwrite the login display name.
      setDirty(false)
      toast.success('Profile saved', { description: 'Recruiters and AI matching now see the updated version.' })
    } catch (e) {
      setFormError(apiErrorMessage(e, 'Could not save your profile'))
    }
  }

  const pickResume = async (file: File | undefined) => {
    if (!file) return
    const problem = validateResumeFile(file)
    if (problem) {
      toast.error(problem)
      return
    }
    ria.readingResume()
    try {
      const updated = await uploadResume.mutateAsync(file)
      setResumePreview(updated)
      setPreviewReviewed(false)
      ria.resumeReady(updated.skills.length)
      window.setTimeout(() => document.getElementById('resume-preview')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Resume upload failed'))
    }
  }

  const removeResume = async () => {
    try {
      await deleteResume.mutateAsync()
      setResumePreview(null)
      setPreviewReviewed(false)
      if (fileRef.current) fileRef.current.value = ''
      setConfirmDeleteResume(false)
      ria.resumeDeleted()
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Could not delete your resume'))
    }
  }

  const editPreview = (patch: Partial<import('@/types').CandidateProfile>) =>
    setResumePreview((prev) => (prev ? { ...prev, ...patch } : prev))
  const applyResumePreview = () => {
    if (!resumePreview) return
    setForm((f) => ({
      ...f,
      name: resumePreview.name || f.name,
      phone: resumePreview.phone || f.phone,
      location: resumePreview.location || f.location,
      currentRole: resumePreview.currentRole || f.currentRole,
      yearsExp: resumePreview.yearsExp != null ? String(resumePreview.yearsExp) : f.yearsExp,
      skills: [...new Set([...f.skills, ...resumePreview.skills])],
      summary: resumePreview.summary || f.summary,
      linkedin: resumePreview.linkedin || f.linkedin,
      github: resumePreview.github || f.github,
    }))
    setDirty(true)
    setResumePreview(null)
    toast.success('Profile filled from your resume', { description: 'Review the details and save your profile.' })
  }

  if (isLoading) return <CandidateLoadingState label="Loading your profile…" />

  if (isError || !profile) {
    return (
      <EmptyState
        icon={FileText}
        title="Profile could not be loaded"
        description={apiErrorMessage(error)}
        action={<Button size="sm" onClick={() => refetch()}>Try again</Button>}
      />
    )
  }

  const completeness = profileCompleteness({ ...profile, ...form, yearsExp: form.yearsExp === '' ? null : Number(form.yearsExp) || null })

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Profile & resume</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            This is what recruiters and AI matching see. Keep it sharp, apply in one click.
          </p>
        </div>
        <Button onClick={save} loading={update.isPending} disabled={!dirty} size="lg">
          {!update.isPending && (
            <>
              <Save className="h-4 w-4" /> {dirty ? 'Save changes' : 'Saved'}
            </>
          )}
          {update.isPending && 'Saving…'}
        </Button>
      </div>

      {params.get('welcome') === '1' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex items-start gap-3 rounded-card border border-success-border bg-success-bg p-5">
          <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-success" />
          <p className="text-sm leading-relaxed text-ink">
            <span className="font-semibold">Account created — welcome aboard.</span> Add your role, skills and resume
            below, then <Link to="/candidate/jobs" className="font-medium text-accent-700 hover:text-accent-600">browse open roles</Link>.
          </p>
        </motion.div>
      )}

      <section id="resume-autofill" className="relative mt-7 overflow-hidden rounded-[1.75rem] border border-accent-100 bg-base-elevated shadow-[0_28px_75px_-38px_rgba(79,70,229,0.55)]">
        <div className="grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1.5 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-100">
              <WandSparkles className="h-3.5 w-3.5" /> Fastest way to complete your profile
            </span>
            <div className="mt-4 flex flex-wrap items-center gap-2.5"><h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Upload your resume. Ria will fill the profile.</h2><RiaAiLabel>Resume parsing</RiaAiLabel></div>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-secondary">
              Skills, experience, role, location and links are extracted for your review before anything is saved.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button size="lg" className="rounded-full px-6" loading={uploadResume.isPending} onClick={() => fileRef.current?.click()}>
                {!uploadResume.isPending && <><UploadCloud className="h-4 w-4" /> {profile.resumeFileName ? 'Replace resume' : 'Upload resume'}</>}
                {uploadResume.isPending && 'Analysing resume…'}
              </Button>
              {profile.resumeFileName && (
                <>
                  <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-accent-50 px-4 py-2 text-sm font-medium text-accent-800 ring-1 ring-inset ring-accent-100">
                    <CheckCircle2 className="h-4 w-4 shrink-0" /> <span className="truncate">{profile.resumeFileName}</span>
                  </span>
                  <Button type="button" variant="danger" size="lg" className="rounded-full px-5" onClick={() => setConfirmDeleteResume(true)}>
                    <Trash2 className="h-4 w-4" /> Delete resume
                  </Button>
                </>
              )}
            </div>
            <p className="mt-3 text-xs text-ink-tertiary">PDF or Word · up to 5 MB · attached to every application</p>
          </div>
          <motion.img
            src="/images/resume-profile.svg"
            alt="Resume converted into a completed candidate profile"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="hidden w-full rounded-[1.5rem] border border-border lg:block"
          />
        </div>
        {resumePreview && (
          <motion.div id="resume-preview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="border-t border-accent-100 bg-accent-50/70 p-6 sm:p-8">
            <div className="flex flex-wrap items-start gap-4">
              <RiaAvatar size={48} />
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-ink">Ria extracted this — review every field</h3>
                <p className="mt-1 text-sm text-ink-secondary">Edit anything, check missing highlights, then confirm. Nothing is applied until you confirm.</p>
              </div>
              <Button type="button" variant="danger" size="sm" className="shrink-0 rounded-full" onClick={() => setConfirmDeleteResume(true)}>
                <Trash2 className="h-4 w-4" /> Delete resume
              </Button>
            </div>
            {(() => {
              const conf = resumePreview.extraction?.confidence
              const fields: Array<[string, string, string | number | null, (v: string) => void]> = [
                ['Name','name',resumePreview.name,(v)=>editPreview({name:v})],
                ['Email','email',resumePreview.email,(v)=>editPreview({email:v})],
                ['Phone','phone',resumePreview.phone,(v)=>editPreview({phone:v||null})],
                ['Location','location',resumePreview.location,(v)=>editPreview({location:v||null})],
                ['Current role','currentRole',resumePreview.currentRole,(v)=>editPreview({currentRole:v||null})],
                ['Years experience','yearsExp',resumePreview.yearsExp,(v)=>editPreview({yearsExp:v===''?null:Number(v)})],
                ['LinkedIn','linkedin',resumePreview.linkedin,(v)=>editPreview({linkedin:v||null})],
                ['GitHub','github',resumePreview.github,(v)=>editPreview({github:v||null})],
                ['Education','education',(resumePreview.education??[]).join(' · ')||null,(v)=>editPreview({education:v?[v]:[]})],
                ['Companies','companies',(resumePreview.companies??[]).join(', ')||null,(v)=>editPreview({companies:v.split(',').map(x=>x.trim()).filter(Boolean)})],
              ]
              return (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {fields.map(([label,key,value,onChange]) => {
                    const c = conf?.[key as keyof typeof conf] ?? (value ? 80 : 0)
                    const missing = value == null || value === ''
                    return (
                      <label key={key} className={`block rounded-2xl border bg-base-elevated p-3 ${missing ? 'border-warn-border ring-1 ring-warn/30' : 'border-border'}`}>
                        <span className="flex items-center justify-between text-xs font-bold text-ink">{label}
                          <span className={`rounded-full px-2 py-0.5 text-[11px] ${missing ? 'bg-warn-bg text-warn' : 'bg-accent-50 text-accent-700'}`}>{missing ? 'Missing' : `${c}% confidence`}</span>
                        </span>
                        <input value={value ?? ''} onChange={(e)=>onChange(e.target.value)} placeholder={missing ? `Add ${label.toLowerCase()}` : ''} className="mt-2 w-full rounded-xl border border-border bg-base px-3 py-2 text-sm text-ink outline-none focus:border-accent-500" />
                      </label>
                    )
                  })}
                  <label className={`block rounded-2xl border bg-base-elevated p-3 sm:col-span-2 ${resumePreview.summary ? 'border-border' : 'border-warn-border'}`}>
                    <span className="flex justify-between text-xs font-bold text-ink">Summary <span className="rounded-full bg-accent-50 px-2 py-0.5 text-[11px] text-accent-700">{resumePreview.summary ? `${conf?.summary ?? 85}% confidence` : 'Missing'}</span></span>
                    <textarea rows={4} value={resumePreview.summary ?? ''} onChange={(e)=>editPreview({summary:e.target.value||null})} className="mt-2 w-full rounded-xl border border-border bg-base px-3 py-2 text-sm text-ink outline-none focus:border-accent-500" />
                  </label>
                  <div className="rounded-2xl border border-border bg-base-elevated p-3 sm:col-span-2">
                    <span className="flex justify-between text-xs font-bold text-ink">Skills ({resumePreview.skills.length}) <span className="rounded-full bg-accent-50 px-2 py-0.5 text-[11px] text-accent-700">{conf?.skills ?? 85}% confidence</span></span>
                    <div className="mt-2"><SkillCombobox skills={resumePreview.skills} onChange={(skills)=>editPreview({skills})} /></div>
                  </div>
                </div>
              )
            })()}
            {!resumePreview.skills.length && !resumePreview.currentRole && !resumePreview.summary && (
              <p className="mt-4 rounded-xl border border-border bg-base-elevated px-3.5 py-3 text-sm text-ink-secondary">Ria could not read text from this file — it may be a scanned image. Upload a text-based PDF/DOCX, or fill the fields above manually. OCR is not bundled in the browser to keep the app light; scanned resumes can be routed to backend OCR when enabled.</p>
            )}
            <label className="mt-5 flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input type="checkbox" checked={previewReviewed} onChange={(e)=>setPreviewReviewed(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
              I reviewed the extracted details and confirm they are correct
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setResumePreview(null)}>Not now</Button>
              <Button disabled={!previewReviewed} onClick={applyResumePreview}><WandSparkles className="h-4 w-4" /> Confirm & apply to profile</Button>
            </div>
          </motion.div>
        )}
      </section>

      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        {/* Form */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="candidate-card p-5 sm:p-7"
        >
          <div className="flex items-center gap-4 border-b border-border pb-5">
            <Avatar name={form.name || profile.name} size={56} />
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-medium text-ink">{form.name || profile.name}</p>
              <p className="flex items-center gap-1.5 truncate text-sm text-ink-tertiary">
                <Mail className="h-3.5 w-3.5 shrink-0" /> {profile.email}
              </p>
              <p className="truncate text-xs text-ink-faint">
                Profile / resume name above · login account: {accountName ?? '—'}{accountEmail ? ` (${accountEmail})` : ''}
              </p>
            </div>
            <Badge variant="accent" className="ml-auto shrink-0">Candidate</Badge>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="profile-name">Profile / resume name</Label>
              <Input id="profile-name" autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} />
              <FieldHint>Name on your resume/profile, shown to recruiters. Your login name{accountName ? ` (${accountName})` : ''} stays separate.</FieldHint>
            </div>
            <div>
              <Label htmlFor="profile-phone">Phone</Label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input id="profile-phone" type="tel" autoComplete="tel" className="pl-10" placeholder="+91 …" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
              </div>
            </div>
            <div>
              <Label htmlFor="profile-role">Current role</Label>
              <Input id="profile-role" placeholder="e.g. Software Engineer" value={form.currentRole} onChange={(e) => set('currentRole', e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="profile-location">Location</Label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                  <Input id="profile-location" className="pl-10" placeholder="City" value={form.location} onChange={(e) => set('location', e.target.value)} />
                </div>
              </div>
              <div>
                <Label htmlFor="profile-years">Years exp.</Label>
                <Input id="profile-years" type="number" min={0} max={60} step="0.5" placeholder="3" value={form.yearsExp} onChange={(e) => set('yearsExp', e.target.value)} />
              </div>
            </div>
          </div>

          <div className="mt-6">
            <Label htmlFor="profile-skill">Skills</Label>
            <SkillCombobox skills={form.skills} onChange={(skills) => set('skills', skills)} />
          </div>

          <div className="mt-6">
            <Label htmlFor="profile-summary">Summary</Label>
            <Textarea
              id="profile-summary"
              rows={4}
              maxLength={1000}
              placeholder="Two or three lines on what you build, your strengths, and what you want next…"
              value={form.summary}
              onChange={(e) => set('summary', e.target.value)}
            />
            <FieldHint>{form.summary.length}/1000</FieldHint>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="profile-linkedin">LinkedIn</Label>
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input id="profile-linkedin" type="url" className="pl-10" placeholder="https://linkedin.com/in/…" value={form.linkedin} onChange={(e) => set('linkedin', e.target.value)} />
              </div>
            </div>
            <div>
              <Label htmlFor="profile-github">GitHub</Label>
              <div className="relative">
                <Code2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input id="profile-github" type="url" className="pl-10" placeholder="https://github.com/…" value={form.github} onChange={(e) => set('github', e.target.value)} />
              </div>
            </div>
          </div>

          <label className="mt-6 flex items-center justify-between gap-3 rounded-lg border border-border bg-base-raised px-4 py-3">
            <span className="flex items-start gap-2.5 text-sm text-ink-secondary">
              <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-accent-700" />
              <span>
                Job alerts & invitations
                <span className="block text-xs leading-relaxed text-ink-faint">
                  Email me when Ria finds a matching role and invites me to apply. Turn off to stop job-alert emails.
                </span>
              </span>
            </span>
            <Switch
              checked={form.jobAlertsOptIn}
              onCheckedChange={(v) => set('jobAlertsOptIn', v)}
              aria-label="Job alerts and invitations opt-in"
            />
          </label>

          {formError && (
            <p role="alert" className="mt-5 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger">
              {formError}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
            <Button onClick={save} loading={update.isPending} disabled={!dirty}>
              {!update.isPending && (
                <>
                  <Save className="h-4 w-4" /> Save profile
                </>
              )}
              {update.isPending && 'Saving…'}
            </Button>
            {dirty && <span className="text-xs text-warn">Unsaved changes</span>}
            {!dirty && (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <CheckCircle2 className="h-3.5 w-3.5" /> All changes saved
              </span>
            )}
          </div>
        </motion.section>

        {/* Rail: completeness + resume */}
        <motion.aside
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-4 lg:sticky lg:top-8"
        >
          <div className="candidate-card p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-medium text-ink">Profile strength</h2>
              <span className="font-display text-2xl font-semibold text-accent-700">{completeness.percent}%</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-base-raised" role="progressbar" aria-valuenow={completeness.percent} aria-valuemin={0} aria-valuemax={100}>
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-accent-600 to-accent-400"
                animate={{ width: `${completeness.percent}%` }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            {completeness.missing.length > 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-ink-tertiary">
                Add {completeness.missing.join(', ')} to reach 100%.
              </p>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-success">
                <CheckCircle2 className="h-3.5 w-3.5" /> Complete — you are match-ready.
              </p>
            )}
            <p className="mt-3 rounded-xl bg-base px-3 py-2.5 text-xs leading-5 text-ink-secondary">
              {profileReadiness({ ...profile, ...form, yearsExp: form.yearsExp === '' ? null : Number(form.yearsExp) || null }).ready
                ? 'Recommendations unlocked — your profile has enough signal for personalised matches.'
                : 'Add at least 3 skills plus two of experience, location, current role or resume to unlock recommendations.'}
            </p>
            {profile.aiProvider && (
              <p className="mt-3 border-t border-border pt-3 text-[11px] text-ink-faint">
                AI provider: {profile.aiProvider === 'LOCAL_FALLBACK' ? 'AI match summary' : 'Gemini-powered'}
              </p>
            )}
          </div>

          <div className="candidate-card p-5">
            <h2 className="font-display text-lg font-medium text-ink">Resume</h2>
            <input
              ref={fileRef}
              type="file"
              accept={RESUME_ACCEPT}
              className="hidden"
              onChange={(e) => {
                pickResume(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                pickResume(e.dataTransfer.files?.[0])
              }}
              disabled={uploadResume.isPending}
              className={cn(
                'mt-4 flex w-full flex-col items-center gap-2 rounded-card border border-dashed px-4 py-6 text-center transition-colors disabled:opacity-60',
                profile.resumeFileName
                  ? 'border-success-border bg-success-bg/40 hover:border-success/60'
                  : 'border-border-strong bg-base-raised hover:border-accent-500/50',
              )}
            >
              <span className={cn(
                'flex h-12 w-12 items-center justify-center rounded-2xl',
                profile.resumeFileName ? 'bg-success-bg text-success' : 'bg-accent-500/12 text-accent-700',
              )}>
                {profile.resumeFileName ? <FileText className="h-6 w-6" /> : <UploadCloud className="h-6 w-6" />}
              </span>
              <span className="max-w-full truncate text-sm font-medium text-ink">
                {uploadResume.isPending ? 'Uploading…' : profile.resumeFileName ?? 'Upload your resume'}
              </span>
              <span className="text-xs leading-relaxed text-ink-tertiary">
                {profile.resumeFileName
                  ? `Uploaded ${profile.resumeUploadedAt ? formatRelativeTime(profile.resumeUploadedAt) : ''} · click or drop to replace`
                  : 'Drag & drop or click · PDF/Word · max 5 MB'}
              </span>
            </button>
            <p className="mt-3 text-xs leading-relaxed text-ink-faint">
              Attached automatically to every application, including ones already submitted.
            </p>
            {profile.resumeFileName && (
              <Button type="button" variant="danger" className="mt-4 w-full" onClick={() => setConfirmDeleteResume(true)}>
                <Trash2 className="h-4 w-4" /> Delete resume
              </Button>
            )}
          </div>

          <Link to="/candidate/jobs" className="block">
            <Button variant="secondary" className="w-full">Browse roles that fit →</Button>
          </Link>
        </motion.aside>
      </div>
      <Dialog open={confirmDeleteResume} onOpenChange={setConfirmDeleteResume}>
        <DialogContent
          open={confirmDeleteResume}
          size="sm"
          title="Delete this resume?"
          description={profile.resumeFileName ? `${profile.resumeFileName} will be removed from your profile. You can upload another resume immediately.` : 'Your resume will be removed. You can upload another immediately.'}
          footer={(
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setConfirmDeleteResume(false)}>Keep resume</Button>
              <Button type="button" variant="danger" loading={deleteResume.isPending} onClick={removeResume}>
                {!deleteResume.isPending && <><Trash2 className="h-4 w-4" /> Delete resume</>}
                {deleteResume.isPending && 'Deleting…'}
              </Button>
            </div>
          )}
        >
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-base p-4">
            <RiaAvatar size={40} />
            <p className="text-sm leading-6 text-ink-secondary">Ria will clear the extracted resume preview too. Your saved profile details stay as they are.</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
