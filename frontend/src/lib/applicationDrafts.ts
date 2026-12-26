import type { Job } from '@/types'

export type ApplyStep = 'cover' | 'details' | 'resume'

export interface ApplicationDraft {
  job: Job
  coverLetter: string
  phone: string
  noticePeriod: string
  currentCtc: string
  expectedCtc: string
  /** 'profile' = resume already on profile, 'new' = file picked in dialog (blob in IndexedDB) */
  resumeChoice: 'profile' | 'new' | null
  resumeFileName: string | null
  step: ApplyStep
  updatedAt: string
}

export const DRAFT_EVENT = 'recruitflow-apply-drafts-changed'

const storageKey = (userKey: string) => `recruitflow-apply-drafts:v1:${userKey.toLowerCase()}`

function readAll(userKey: string): Record<string, ApplicationDraft> {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userKey)) ?? '{}') as Record<string, ApplicationDraft>
  } catch {
    return {}
  }
}

function writeAll(userKey: string, drafts: Record<string, ApplicationDraft>) {
  try {
    localStorage.setItem(storageKey(userKey), JSON.stringify(drafts))
  } catch { /* quota — draft simply will not persist */ }
  window.dispatchEvent(new CustomEvent(DRAFT_EVENT))
}

export function listDrafts(userKey: string | null): ApplicationDraft[] {
  if (!userKey) return []
  return Object.values(readAll(userKey)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function getDraft(userKey: string | null, jobId: string): ApplicationDraft | null {
  if (!userKey) return null
  return readAll(userKey)[jobId] ?? null
}

export function saveDraft(userKey: string, draft: ApplicationDraft) {
  const all = readAll(userKey)
  all[draft.job.id] = { ...draft, updatedAt: new Date().toISOString() }
  writeAll(userKey, all)
}

export function clearDraft(userKey: string | null, jobId: string) {
  if (!userKey) return
  const all = readAll(userKey)
  if (!(jobId in all)) return
  delete all[jobId]
  writeAll(userKey, all)
  void deleteDraftResume(userKey, jobId)
}

/* Picked resume files cannot live in localStorage, so the blob goes to
   IndexedDB keyed by user+job and is restored exactly on resume. */
const DB_NAME = 'recruitflow-apply-drafts'
const STORE = 'resume-files'
const fileKey = (userKey: string, jobId: string) => `${userKey.toLowerCase()}:${jobId}`

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveDraftResume(userKey: string, jobId: string, file: File) {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(file, fileKey(userKey, jobId))
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch { /* file name still saved in draft; user can re-pick */ }
}

export async function getDraftResume(userKey: string, jobId: string): Promise<File | null> {
  try {
    const db = await openDb()
    const file = await new Promise<File | null>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(fileKey(userKey, jobId))
      req.onsuccess = () => resolve((req.result as File) ?? null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return file
  } catch {
    return null
  }
}

export async function deleteDraftResume(userKey: string, jobId: string) {
  try {
    const db = await openDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(fileKey(userKey, jobId))
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
    db.close()
  } catch { /* ignore */ }
}
