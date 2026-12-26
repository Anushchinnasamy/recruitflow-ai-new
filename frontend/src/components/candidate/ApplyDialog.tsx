import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle2, FileText, MapPin, Sparkles, UploadCloud } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Input, Label, Textarea, FieldHint } from '@/components/ui/Input'
import { ScoreRing } from '@/components/ui/ScoreRing'
import { useApply, useCandidateProfile, useUploadResume } from '@/hooks/useCandidate'
import { apiErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Application, Job } from '@/types'
import { RESUME_ACCEPT, jobTitle, validateResumeFile } from './utils'
import { SalaryLine } from '@/components/jobs/Salary'
import { RiaAiLabel, RiaAvatar, ria } from '@/components/ai/Ria'
import { useAuthStore } from '@/store/auth'
import {
  clearDraft, getDraft, getDraftResume, saveDraft, saveDraftResume, type ApplyStep,
} from '@/lib/applicationDrafts'

const NOTICE_OPTIONS = ['Immediate', '15 days', '30 days', '45 days', '60 days', '90 days']

export function ApplyDialog({
  job,
  open,
  onOpenChange,
}: {
  job: Job | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data: profile } = useCandidateProfile(open)
  const apply = useApply()
  const uploadResume = useUploadResume()
  const fileRef = useRef<HTMLInputElement>(null)

  const [coverLetter, setCoverLetter] = useState('')
  const [phone, setPhone] = useState('')
  const [noticePeriod, setNoticePeriod] = useState('30 days')
  const [currentCtc, setCurrentCtc] = useState('')
  const [expectedCtc, setExpectedCtc] = useState('')
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Application | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState<ApplyStep>('cover')
  const [restored, setRestored] = useState(false)
  const touchedRef = useRef(false)
  const email = useAuthStore((s) => s.email)
  const userId = useAuthStore((s) => s.userId)
  const accountName = useAuthStore((s) => s.name)
  const userKey = email ?? userId

  // Restore a saved draft (per user+job) exactly where the candidate left off.
  useEffect(() => {
    if (!open || !job) return
    setError(null)
    setDone(null)
    const draft = getDraft(userKey, job.id)
    if (draft) {
      touchedRef.current = true
      setRestored(true)
      setCoverLetter(draft.coverLetter)
      setPhone(draft.phone)
      setNoticePeriod(draft.noticePeriod)
      setCurrentCtc(draft.currentCtc)
      setExpectedCtc(draft.expectedCtc)
      setStep(draft.step)
      setResumeFile(null)
      if (draft.resumeChoice === 'new' && userKey) {
        void getDraftResume(userKey, job.id).then((f) => { if (f) setResumeFile(f) })
      }
      window.setTimeout(() => {
        document.getElementById(`apply-step-${draft.step}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 250)
    } else {
      touchedRef.current = false
      setRestored(false)
      setResumeFile(null)
      setCoverLetter('')
      setPhone('')
      setCurrentCtc('')
      setExpectedCtc('')
      setNoticePeriod('30 days')
      setStep('cover')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, job?.id])

  useEffect(() => {
    if (open && profile?.phone && !phone && !touchedRef.current) setPhone(profile.phone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, profile?.phone])

  // Autosave draft on every change so tab switches / refresh / route changes
  // can resume. Cleared on submit or discard.
  useEffect(() => {
    if (!open || !job || !userKey || done || !touchedRef.current) return
    saveDraft(userKey, {
      job, coverLetter, phone, noticePeriod, currentCtc, expectedCtc,
      resumeChoice: resumeFile ? 'new' : profile?.resumeFileName ? 'profile' : null,
      resumeFileName: resumeFile?.name ?? profile?.resumeFileName ?? null,
      step, updatedAt: new Date().toISOString(),
    })
  }, [open, job, userKey, done, coverLetter, phone, noticePeriod, currentCtc, expectedCtc, resumeFile, profile?.resumeFileName, step])

  const markTouched = (s: ApplyStep) => { touchedRef.current = true; setStep(s) }
  const discardDraft = () => {
    if (job) clearDraft(userKey, job.id)
    touchedRef.current = false
    setRestored(false)
    setCoverLetter(''); setCurrentCtc(''); setExpectedCtc(''); setNoticePeriod('30 days'); setResumeFile(null); setStep('cover')
    onOpenChange(false)
  }

  if (!job) return null

  const pickResume = (file: File | undefined) => {
    if (!file) return
    const problem = validateResumeFile(file)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setResumeFile(file)
    markTouched('resume')
    if (userKey && job) void saveDraftResume(userKey, job.id, file)
  }

  const submit = async () => {
    setError(null)
    if (!profile?.resumeFileName && !resumeFile) {
      setError('Add your resume to apply — PDF or Word, up to 5 MB. It is saved to your profile for next time.')
      return
    }
    setSubmitting(true)
    ria.comparingRole(jobTitle(job))
    try {
      if (resumeFile) await uploadResume.mutateAsync(resumeFile)
      const application = await apply.mutateAsync({
        jobId: job.id,
        coverLetter: coverLetter.trim() || undefined,
        phone: phone.trim() || undefined,
        noticePeriod,
        currentCtc: currentCtc.trim() || undefined,
        expectedCtc: expectedCtc.trim() || undefined,
      })
      clearDraft(userKey, job.id)
      touchedRef.current = false
      setDone(application)
      ria.matchReady(application.matchScore)
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not submit your application'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        open={open}
        size="lg"
        title={done ? 'Application sent' : `Apply — ${jobTitle(job)}`}
        description={
          done
            ? undefined
            : `${job.structured?.location ?? ''}${job.structured?.years_exp != null ? ` · ${job.structured.years_exp}+ yrs` : ''} · Your profile and resume go to the recruiting team with an AI match summary.`
        }
        footer={
          done ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link to="/candidate/applications" className="flex-1" onClick={() => onOpenChange(false)}>
                <Button className="w-full">Track my application</Button>
              </Link>
              <Button variant="secondary" className="flex-1" onClick={() => onOpenChange(false)}>
                Keep browsing roles
              </Button>
            </div>
          ) : (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {(restored || touchedRef.current) && (
                <Button variant="ghost" onClick={discardDraft} disabled={submitting}>
                  Discard draft
                </Button>
              )}
              <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
                Save draft & close
              </Button>
              <Button onClick={submit} loading={submitting} size="lg" className="sm:min-w-48">
                {!submitting && (
                  <>
                    <Sparkles className="h-4 w-4" /> Submit application
                  </>
                )}
                {submitting && 'Submitting…'}
              </Button>
            </div>
          )
        }
      >
        {done ? (
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="py-2 text-center">
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 18 }}
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success-bg text-success"
            >
              <RiaAvatar size={52} />
            </motion.span>
            <h3 className="mt-4 font-display text-2xl font-semibold text-ink">You are in the running</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-secondary">
              {done.jobTitle} · applied just now. Every status change will appear on your application timeline.
            </p>
            {done.matchScore != null && (
              <div className="mx-auto mt-6 flex max-w-sm items-center gap-4 rounded-card border border-border bg-base-raised p-4 text-left">
                <ScoreRing score={done.matchScore} size={64} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    Ria’s AI match {done.matchScore}/100 <RiaAiLabel>Match score & reasoning</RiaAiLabel>
                    <span className="ml-2 text-xs font-normal text-ink-faint">
                      {done.aiProvider === 'LOCAL_FALLBACK' || !done.aiProvider ? 'AI match summary' : 'Gemini-powered'}
                    </span>
                  </p>
                  {done.reasoning && <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-ink-secondary">{done.reasoning}</p>}
                </div>
              </div>
            )}
          </motion.div>
        ) : (
          <div className="space-y-5">
            {restored && (
              <p role="status" className="rounded-lg border border-accent-100 bg-accent-50 px-3.5 py-2.5 text-sm text-accent-800">
                Welcome back — your draft was restored exactly where you left off. Changes save automatically.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border bg-base-raised px-4 py-3 text-sm text-ink-secondary">
              <span className="font-medium text-ink">{profile?.name ?? 'Your profile'}</span>
              <span className="text-xs text-ink-faint">profile / resume name{accountName ? ` · login: ${accountName}` : ''}</span>
              {job.structured?.location && (
                <span className="inline-flex items-center gap-1 text-xs">
                  <MapPin className="h-3.5 w-3.5" /> {job.structured.location}
                </span>
              )}
              <SalaryLine salary={job} className="text-xs font-medium" iconClassName="h-3.5 w-3.5" />
              <Link to="/candidate/profile" className="ml-auto text-xs font-medium text-accent-700 hover:text-accent-600" onClick={() => onOpenChange(false)}>
                Edit profile
              </Link>
            </div>

            <div id="apply-step-cover" onFocus={() => markTouched('cover')}>
              <Label htmlFor="apply-cover">Cover letter <span className="normal-case text-ink-faint">(optional, but it helps)</span></Label>
              <Textarea
                id="apply-cover"
                rows={4}
                maxLength={2000}
                placeholder="Why this role, and what you would bring in the first 90 days…"
                value={coverLetter}
                onChange={(e) => { markTouched('cover'); setCoverLetter(e.target.value) }}
              />
              <FieldHint>{coverLetter.length}/2000</FieldHint>
            </div>

            <div id="apply-step-details" className="grid gap-4 sm:grid-cols-2" onFocus={() => markTouched('details')}>
              <div>
                <Label htmlFor="apply-phone">Phone</Label>
                <Input id="apply-phone" type="tel" autoComplete="tel" placeholder="+91 …" value={phone} onChange={(e) => { markTouched('details'); setPhone(e.target.value) }} />
              </div>
              <div>
                <Label htmlFor="apply-notice">Notice period</Label>
                <select
                  id="apply-notice"
                  value={noticePeriod}
                  onChange={(e) => { markTouched('details'); setNoticePeriod(e.target.value) }}
                  className="flex h-11 w-full rounded-lg border border-border-strong bg-base-raised px-3.5 text-sm text-ink transition-colors focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/25"
                >
                  {NOTICE_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="apply-current-ctc">Current CTC</Label>
                <Input id="apply-current-ctc" placeholder="e.g. ₹9 LPA" value={currentCtc} onChange={(e) => { markTouched('details'); setCurrentCtc(e.target.value) }} />
              </div>
              <div>
                <Label htmlFor="apply-expected-ctc">Expected CTC</Label>
                <Input id="apply-expected-ctc" placeholder="e.g. ₹14 LPA" value={expectedCtc} onChange={(e) => { markTouched('details'); setExpectedCtc(e.target.value) }} />
              </div>
            </div>

            <div id="apply-step-resume">
              <Label>Resume</Label>
              <input
                ref={fileRef}
                type="file"
                accept={RESUME_ACCEPT}
                className="hidden"
                onChange={(e) => pickResume(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  pickResume(e.dataTransfer.files?.[0])
                }}
                className={cn(
                  'flex w-full items-center gap-3.5 rounded-card border border-dashed px-4 py-4 text-left transition-colors',
                  resumeFile || profile?.resumeFileName
                    ? 'border-success-border bg-success-bg/40 hover:border-success/60'
                    : 'border-border-strong bg-base-raised hover:border-accent-500/50',
                )}
              >
                <span className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                  resumeFile || profile?.resumeFileName ? 'bg-success-bg text-success' : 'bg-accent-500/12 text-accent-700',
                )}>
                  {resumeFile || profile?.resumeFileName ? <FileText className="h-5 w-5" /> : <UploadCloud className="h-5 w-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">
                    {resumeFile?.name ?? profile?.resumeFileName ?? 'Upload your resume'}
                  </span>
                  <span className="block text-xs text-ink-tertiary">
                    {resumeFile
                      ? 'Will be saved to your profile on submit'
                      : profile?.resumeFileName
                        ? 'On file from your profile — click to replace'
                        : 'Drag & drop or click · PDF/Word · max 5 MB'}
                  </span>
                </span>
                {(resumeFile || profile?.resumeFileName) && <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />}
              </button>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger">
                {error}
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
