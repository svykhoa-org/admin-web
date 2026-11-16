import {
  abortUpload,
  completeUpload,
  getVideoSource,
  initUpload,
  resignUpload,
} from '@/services/VideoSource'
import type { UploadCredentials, VideoSourceDto } from '@/services/VideoSource'
import { useAuthStore } from '@/store/authStore'
import { getApiErrorMessage } from '@/utils/apiResponse'
import axios from 'axios'
import { DetailedError, Upload, defaultOptions } from 'tus-js-client'
import type { HttpRequest, HttpResponse } from 'tus-js-client'
import { create } from 'zustand'

// Uploads video files straight to the video provider over TUS (resumable), through the
// /video-sources API: init → upload → complete → wait for encoding.

// ─── Constants ────────────────────────────────────────────────────────────────
/** Uploads running at once (preparing, uploading, completing); two already fill most uplinks. */
const MAX_ACTIVE_UPLOADS = 2
/** Bounds what one dropped request loses and keeps requests short enough to re-sign in time. */
const CHUNK_SIZE = 50 * 1024 * 1024
/** Retry schedule for network drops and provider 5xx (ms). */
const RETRY_DELAYS = [0, 3000, 10000, 30000, 60000, 120000]
/** Re-sign this long before the upload credentials expire (the provider checks every request). */
const REFRESH_MARGIN_MS = 30 * 60 * 1000
/** Status check while the provider encodes. */
const POLL_MS = 15000
const RECORD_PREFIX = 'vsu_'
/** Keys whose change in another tab means the signed-in user may have changed. */
const SESSION_STORAGE_KEYS = ['auth-storage', 'access_token']

// ─── Public types ─────────────────────────────────────────────────────────────
export type VideoUploadStatus =
  | 'queued'
  | 'preparing'
  | 'uploading'
  | 'completing'
  | 'processing'
  | 'ready'
  | 'error'
  | 'cancelled'

export interface VideoUploadTask {
  id: string
  label: string
  filename: string
  fileSize: number
  status: VideoUploadStatus
  progress: number
  speedText: string
  etaText: string
  errorMsg: string
  sourceId: string | null
  /** The upload continued a source started earlier (after a reload or a failure). */
  resumed: boolean
}

export interface EnqueueOptions {
  label: string
  /** Called once the source id is known (new or resumed), before the bytes finish. */
  onSourceReady?: (sourceId: string) => void
}

// ─── Internal runtime (not in Zustand state) ─────────────────────────────────
interface TaskRuntime {
  file: File
  fileKey: string
  userId: string
  /** Bumped by cancel/retry/dismiss/session change: continuations of older runs stop. */
  runId: number
  cancelled: boolean
  failedOp: 'upload' | 'cancel' | null
  sourceId: string | null
  credentials: UploadCredentials | null
  credentialsStale: boolean
  resigning: Promise<void> | null
  /** Consecutive auth rejections from the provider; reset on any 2xx. */
  authRejections: number
  upload: Upload | null
  rejectUpload: ((error: Error) => void) | null
  releaseLock: (() => void) | null
  pollTimer: ReturnType<typeof setTimeout> | null
  listeners: ((sourceId: string) => void)[]
  /** Last source id passed to listeners: a retry that starts a new source notifies again. */
  notifiedSourceId: string | null
  speedSamples: { time: number; bytes: number }[]
}

// Module-level: survives component unmounts.
const runtimes = new Map<string, TaskRuntime>()

/** The run was cancelled or superseded; never retried. */
class UploadStopped extends Error {}
/** A resume check (HEAD) answered with an error that must not start the upload over. */
class HeadRejected extends Error {
  constructor(readonly status: number) {
    super(`tus: resume check answered ${status}`)
  }
}

// ─── Session ──────────────────────────────────────────────────────────────────
function persistedUserId(): string | null {
  try {
    if (!localStorage.getItem('access_token')) return null
    const raw = localStorage.getItem('auth-storage')
    const parsed = raw ? (JSON.parse(raw) as { state?: { user?: { id?: string } | null } }) : null
    return parsed?.state?.user?.id ?? null
  } catch {
    return null
  }
}

let sessionUserId: string | null = useAuthStore.getState().user?.id ?? null

// ─── Persistence (best effort: failures only cost resume after a reload) ─────
const fileKeyOf = (file: File) => `${file.name}::${file.size}::${file.lastModified}`
const recordKey = (rt: Pick<TaskRuntime, 'userId' | 'fileKey'>) =>
  `${RECORD_PREFIX}${rt.userId}_${encodeURIComponent(rt.fileKey)}`

function readRecord(rt: Pick<TaskRuntime, 'userId' | 'fileKey'>): string | null {
  try {
    const raw = localStorage.getItem(recordKey(rt))
    return raw ? ((JSON.parse(raw) as { sourceId?: string }).sourceId ?? null) : null
  } catch {
    return null
  }
}

function writeRecord(rt: TaskRuntime, sourceId: string) {
  try {
    localStorage.setItem(recordKey(rt), JSON.stringify({ sourceId, savedAt: Date.now() }))
  } catch {
    /* storage full or blocked: this session still resumes from memory */
  }
}

function removeRecord(rt: TaskRuntime) {
  try {
    localStorage.removeItem(recordKey(rt))
  } catch {
    /* ignore */
  }
}

/** Has an upload of this file been started before (by the signed-in user)? */
export function hasResumableUpload(file: File): boolean {
  const userId = useAuthStore.getState().user?.id
  return !!userId && !!readRecord({ userId, fileKey: fileKeyOf(file) })
}

type UrlStorage = typeof defaultOptions.urlStorage
type PreviousUpload = Awaited<ReturnType<UrlStorage['findAllUploads']>>[number]

/**
 * tus URL storage that falls back to memory when localStorage is unusable (quota, private mode,
 * blocked). tus's own storage can throw synchronously and resolves `null` when storage is off.
 */
const memoryUploads = new Map<string, PreviousUpload & { fingerprint: string }>()
async function attempt<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch {
    return fallback
  }
}
const urlStorage: UrlStorage = {
  async findAllUploads() {
    const stored = await attempt(() => defaultOptions.urlStorage.findAllUploads(), [])
    return [...stored, ...memoryUploads.values()]
  },
  async findUploadsByFingerprint(fingerprint) {
    const stored = await attempt(
      () => defaultOptions.urlStorage.findUploadsByFingerprint(fingerprint),
      [],
    )
    const inMemory = [...memoryUploads.values()].filter(u => u.fingerprint === fingerprint)
    return [...stored, ...inMemory]
  },
  async removeUpload(urlStorageKey) {
    memoryUploads.delete(urlStorageKey)
    await attempt(() => defaultOptions.urlStorage.removeUpload(urlStorageKey), undefined)
  },
  async addUpload(fingerprint, upload) {
    const key = await attempt(
      () => defaultOptions.urlStorage.addUpload(fingerprint, upload),
      null as string | null,
    )
    if (key) return key
    const memoryKey = `memory::${fingerprint}::${Math.random().toString(36).slice(2)}`
    memoryUploads.set(memoryKey, { ...upload, urlStorageKey: memoryKey, fingerprint })
    return memoryKey
  },
}

const fingerprintOf = (sourceId: string) => `video-source:${sourceId}`

async function forgetUploadUrl(sourceId: string) {
  const previous = await urlStorage.findUploadsByFingerprint(fingerprintOf(sourceId))
  await Promise.all(previous.map(p => urlStorage.removeUpload(p.urlStorageKey)))
}

// ─── Cross-tab lock: one writer per file ──────────────────────────────────────
/** Resolves to a release function, or null when another tab holds the file. */
function acquireLock(rt: TaskRuntime): Promise<(() => void) | null> {
  if (typeof navigator === 'undefined' || !navigator.locks) return Promise.resolve(() => {})
  return new Promise(resolve => {
    void navigator.locks.request(recordKey(rt), { ifAvailable: true }, lock => {
      if (!lock) {
        resolve(null)
        return undefined
      }
      return new Promise<void>(release => resolve(release))
    })
  })
}

function releaseLock(rt: TaskRuntime) {
  rt.releaseLock?.()
  rt.releaseLock = null
}

// ─── Errors ───────────────────────────────────────────────────────────────────
function httpStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined
}

function errorMessage(error: unknown, fallback: string): string {
  // Failures inside tus hooks (e.g. a re-sign) arrive wrapped in a DetailedError.
  const cause = error instanceof DetailedError ? (error.causingError ?? error) : error
  if (axios.isAxiosError<{ errorCode?: string }>(cause)) {
    const code = cause.response?.data?.errorCode
    if (code === 'VIDEO_PROVIDER_NOT_CONFIGURED') return 'Hệ thống video chưa được cấu hình.'
    if (code === 'VIDEO_PROVIDER_UNAVAILABLE')
      return 'Không kết nối được dịch vụ video, vui lòng thử lại sau.'
    return getApiErrorMessage(cause, fallback)
  }
  if (error instanceof DetailedError) return 'Tải lên bị gián đoạn. Bấm thử lại để tiếp tục.'
  return getApiErrorMessage(error, fallback)
}

// ─── Format helpers ───────────────────────────────────────────────────────────
function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`
  if (b < 1073741824) return `${(b / 1048576).toFixed(1)} MB`
  return `${(b / 1073741824).toFixed(2)} GB`
}

function formatEta(secs: number): string {
  if (!isFinite(secs) || secs < 0) return '—'
  if (secs < 60) return `${Math.round(secs)}s`
  if (secs < 3600) return `${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s`
  return `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`
}

const ACTIVE: VideoUploadStatus[] = ['preparing', 'uploading', 'completing']
const UNFINISHED: VideoUploadStatus[] = ['queued', ...ACTIVE]

// ─── Store definition ─────────────────────────────────────────────────────────
interface VideoUploadState {
  tasks: Record<string, VideoUploadTask>
}

interface VideoUploadActions {
  enqueue: (file: File, opts: EnqueueOptions) => string
  cancel: (taskId: string) => Promise<void>
  retry: (taskId: string) => void
  dismiss: (taskId: string) => Promise<void>
}

export const useVideoSourceUploadStore = create<VideoUploadState & VideoUploadActions>(
  (set, get) => {
    function patch(taskId: string, update: Partial<VideoUploadTask>) {
      if (!get().tasks[taskId]) return
      set(state => ({
        tasks: { ...state.tasks, [taskId]: { ...state.tasks[taskId], ...update } },
      }))
    }

    function removeTask(taskId: string) {
      runtimes.delete(taskId)
      set(state => {
        const next = { ...state.tasks }
        delete next[taskId]
        return { tasks: next }
      })
    }

    /** Is this run still the one that should act (not superseded, cancelled or signed out)? */
    function isLive(taskId: string, rt: TaskRuntime, runId: number) {
      return (
        runtimes.get(taskId) === rt &&
        rt.runId === runId &&
        !rt.cancelled &&
        rt.userId === sessionUserId
      )
    }

    function notifySource(taskId: string, rt: TaskRuntime, sourceId: string) {
      rt.sourceId = sourceId
      patch(taskId, { sourceId })
      if (rt.notifiedSourceId === sourceId) return
      rt.notifiedSourceId = sourceId
      for (const listener of rt.listeners) listener(sourceId)
    }

    function fail(taskId: string, rt: TaskRuntime, message: string, op: 'upload' | 'cancel') {
      rt.failedOp = op
      releaseLock(rt)
      patch(taskId, { status: 'error', errorMsg: message, speedText: '—', etaText: '—' })
      pump()
    }

    function stopRun(rt: TaskRuntime) {
      if (rt.pollTimer) clearTimeout(rt.pollTimer)
      rt.pollTimer = null
      rt.rejectUpload?.(new UploadStopped())
      rt.rejectUpload = null
      void rt.upload?.abort(false).catch(() => undefined)
      rt.upload = null
    }

    // ── Queue ───────────────────────────────────────────────────────────────
    function pump() {
      const tasks = Object.values(get().tasks)
      let free = MAX_ACTIVE_UPLOADS - tasks.filter(t => ACTIVE.includes(t.status)).length
      for (const task of tasks) {
        if (free <= 0) break
        if (task.status !== 'queued') continue
        free--
        void runUpload(task.id)
      }
    }

    // ── Progress ────────────────────────────────────────────────────────────
    function updateProgress(taskId: string, rt: TaskRuntime, sent: number, total: number) {
      const now = Date.now()
      rt.speedSamples.push({ time: now, bytes: sent })
      rt.speedSamples = rt.speedSamples.filter(s => now - s.time < 5000)
      let speedText = '—'
      let etaText = '—'
      const first = rt.speedSamples[0]
      const last = rt.speedSamples[rt.speedSamples.length - 1]
      const dt = (last.time - first.time) / 1000
      const speed = dt > 0 ? (last.bytes - first.bytes) / dt : 0
      if (speed > 0) {
        speedText = `${formatBytes(speed)}/s`
        etaText = formatEta((total - sent) / speed)
      }
      const pct = total > 0 ? Math.min((sent / total) * 100, 100) : 0
      patch(taskId, { progress: Math.round(pct * 10) / 10, speedText, etaText })
    }

    // ── Upload run ──────────────────────────────────────────────────────────
    async function runUpload(taskId: string) {
      const rt = runtimes.get(taskId)
      if (!rt) return
      const runId = ++rt.runId
      rt.cancelled = false
      rt.failedOp = null
      const live = () => isLive(taskId, rt, runId)
      patch(taskId, { status: 'preparing', errorMsg: '' })

      try {
        if (!rt.releaseLock) {
          const release = await acquireLock(rt)
          if (!live()) return release?.()
          if (!release) return fail(taskId, rt, 'File đang được tải lên ở tab khác.', 'upload')
          rt.releaseLock = release
        }

        // In-session retries use memory first, so a storage failure never forks a new source.
        let sourceId = rt.sourceId ?? readRecord(rt)
        let credentials: UploadCredentials | null = null
        if (sourceId) {
          try {
            credentials = (await resignUpload({ id: sourceId })).upload
            if (!live()) return
          } catch (error) {
            if (!live()) return
            const status = httpStatus(error)
            if (status === 409) {
              const { source } = await getVideoSource({ id: sourceId })
              if (!live()) return
              if (source.status === 'PROCESSING' || source.status === 'READY') {
                // The bytes already arrived (an earlier complete may have been lost).
                notifySource(taskId, rt, sourceId)
                patch(taskId, { resumed: true })
                return await complete(taskId, rt, runId, sourceId)
              }
            } else if (status !== 404) {
              throw error
            }
            // FAILED (e.g. abandoned) or gone: start a new source.
            void forgetUploadUrl(sourceId)
            removeRecord(rt)
            rt.sourceId = null
            sourceId = null
          }
          if (sourceId) patch(taskId, { resumed: true })
        }

        if (!sourceId) {
          const created = await initUpload({
            filename: rt.file.name,
            size: rt.file.size,
            mimeType: rt.file.type || 'video/mp4',
          })
          if (!live()) {
            // Cancelled or dismissed while the source was being created: do not leave it
            // behind. Skip it after a session change: the API token may be another user's.
            if (rt.cancelled && rt.userId === sessionUserId) {
              void abortUpload({ id: created.source.id }).catch(() => undefined)
            }
            return
          }
          sourceId = created.source.id
          credentials = created.upload
          writeRecord(rt, sourceId)
        }

        rt.credentials = credentials
        rt.credentialsStale = false
        rt.authRejections = 0
        notifySource(taskId, rt, sourceId)

        patch(taskId, { status: 'uploading' })
        await transfer(taskId, rt, runId, sourceId)
        if (!live()) return
        await complete(taskId, rt, runId, sourceId)
      } catch (error) {
        if (!live() || error instanceof UploadStopped) return
        fail(taskId, rt, errorMessage(error, 'Tải video lên thất bại.'), 'upload')
      }
    }

    function transfer(taskId: string, rt: TaskRuntime, runId: number, sourceId: string) {
      const live = () => isLive(taskId, rt, runId)

      const refresh = () => {
        rt.resigning ??= resignUpload({ id: sourceId })
          .then(({ upload }) => {
            rt.credentials = upload
            rt.credentialsStale = false
          })
          .finally(() => {
            rt.resigning = null
          })
        return rt.resigning
      }

      return new Promise<void>((resolve, reject) => {
        rt.rejectUpload = reject
        const credentials = rt.credentials!
        const upload = new Upload(rt.file, {
          endpoint: credentials.endpoint,
          // Sent exactly as signed: it carries the server's reference for recovery.
          metadata: credentials.metadata,
          chunkSize: CHUNK_SIZE,
          retryDelays: RETRY_DELAYS,
          fingerprint: async () => fingerprintOf(sourceId),
          urlStorage,
          // Kept until the server confirms completion, so a lost "complete" is retried
          // without sending the file again.
          removeFingerprintOnSuccess: false,

          onBeforeRequest: async (req: HttpRequest) => {
            if (!live()) throw new UploadStopped()
            const expiresAt = Date.parse(rt.credentials!.expiresAt)
            if (rt.credentialsStale || expiresAt - Date.now() < REFRESH_MARGIN_MS) await refresh()
            if (!live()) throw new UploadStopped()
            for (const [name, value] of Object.entries(rt.credentials!.headers)) {
              req.setHeader(name, value)
            }
          },

          onAfterResponse: (req: HttpRequest, res: HttpResponse) => {
            const status = res.getStatus()
            if (status >= 200 && status < 300) {
              // Only an accepted upload request proves the credentials work; a resume check
              // (HEAD) can pass while every PATCH is still refused.
              if (req.getMethod() !== 'HEAD') rt.authRejections = 0
              return
            }
            // tus answers any failed resume check (except 423) by starting the upload over
            // from byte 0 and forgetting the upload URL. Only a missing upload (404/410)
            // should do that; turn the rest into errors that onShouldRetry decides on.
            const isGone = status === 404 || status === 410 || status === 423
            if (req.getMethod() === 'HEAD' && !isGone) throw new HeadRejected(status)
          },

          onShouldRetry: (err: DetailedError) => {
            if (!live() || err.causingError instanceof UploadStopped) return false
            const status =
              err.causingError instanceof HeadRejected
                ? err.causingError.status
                : (err.originalResponse?.getStatus() ?? 0)
            const method = err.originalRequest?.getMethod()
            if ((status === 400 || status === 401 || status === 403) && method !== 'POST') {
              // Signature expired or rejected: re-sign once per run of rejections.
              rt.authRejections++
              rt.credentialsStale = true
              return rt.authRejections <= 1
            }
            if (axios.isAxiosError(err.causingError)) {
              // Re-signing itself failed: retry only transient failures.
              const resignStatus = err.causingError.response?.status
              return resignStatus === undefined || resignStatus >= 500
            }
            const transient =
              status === 0 || status >= 500 || status === 409 || status === 423 || status === 429
            return transient && navigator.onLine !== false
          },

          onProgress: (sent, total) => {
            if (live()) updateProgress(taskId, rt, sent, total)
          },
          onSuccess: () => {
            rt.rejectUpload = null
            resolve()
          },
          onError: error => {
            rt.rejectUpload = null
            reject(error)
          },
        })
        rt.upload = upload

        upload
          .findPreviousUploads()
          .then(previous => {
            if (!live()) return reject(new UploadStopped())
            if (previous.length > 0) upload.resumeFromPreviousUpload(previous[0])
            upload.start()
          })
          .catch(reject)
      })
    }

    async function complete(taskId: string, rt: TaskRuntime, runId: number, sourceId: string) {
      patch(taskId, { status: 'completing', progress: 100, speedText: '—', etaText: '—' })
      const { source } = await completeUpload({ id: sourceId })
      if (!isLive(taskId, rt, runId)) return
      rt.upload = null
      await forgetUploadUrl(sourceId)
      removeRecord(rt)
      releaseLock(rt)
      applySourceStatus(taskId, rt, runId, source)
      pump()
    }

    function applySourceStatus(
      taskId: string,
      rt: TaskRuntime,
      runId: number,
      source: VideoSourceDto,
    ) {
      if (source.status === 'READY') return patch(taskId, { status: 'ready' })
      if (source.status === 'FAILED') {
        rt.failedOp = null
        return patch(taskId, {
          status: 'error',
          errorMsg: source.errorMessage || 'Video xử lý thất bại, vui lòng tải lại file khác.',
        })
      }
      patch(taskId, { status: 'processing' })
      schedulePoll(taskId, rt, runId, source.id)
    }

    /** One request at a time: the next check is scheduled only after the previous answer. */
    function schedulePoll(taskId: string, rt: TaskRuntime, runId: number, sourceId: string) {
      rt.pollTimer = setTimeout(() => {
        rt.pollTimer = null
        getVideoSource({ id: sourceId })
          .then(({ source }) => {
            if (isLive(taskId, rt, runId)) applySourceStatus(taskId, rt, runId, source)
          })
          .catch((error: unknown) => {
            if (!isLive(taskId, rt, runId)) return
            const status = httpStatus(error)
            if (status === 401 || status === 403 || status === 404) {
              rt.failedOp = null
              return patch(taskId, {
                status: 'error',
                errorMsg:
                  status === 404
                    ? 'Nguồn video không còn tồn tại.'
                    : 'Không còn quyền xem trạng thái video.',
              })
            }
            schedulePoll(taskId, rt, runId, sourceId) // network or server hiccup
          })
      }, POLL_MS)
    }

    // ── Cancel ──────────────────────────────────────────────────────────────
    /** DELETE the source. Its outcome is always recorded, even though the run is cancelled. */
    async function abortSource(taskId: string, rt: TaskRuntime, runId: number) {
      const current = () => runtimes.get(taskId) === rt && rt.runId === runId
      const sourceId = rt.sourceId ?? readRecord(rt)
      if (!sourceId) {
        releaseLock(rt)
        patch(taskId, { status: 'cancelled', errorMsg: '' })
        return pump()
      }
      if (!rt.releaseLock) {
        const release = await acquireLock(rt)
        if (!current()) return release?.()
        if (!release) return fail(taskId, rt, 'File đang được tải lên ở tab khác.', 'cancel')
        rt.releaseLock = release
      }
      try {
        await abortUpload({ id: sourceId })
        if (!current()) return
        await forgetUploadUrl(sourceId)
        removeRecord(rt)
        rt.sourceId = null
        releaseLock(rt)
        patch(taskId, { status: 'cancelled', errorMsg: '', speedText: '—', etaText: '—' })
        pump()
      } catch (error) {
        if (!current()) return
        const message =
          httpStatus(error) === 409
            ? 'Video đang được sử dụng, không thể huỷ nguồn này.'
            : errorMessage(error, 'Huỷ tải lên thất bại.')
        fail(taskId, rt, message, 'cancel')
      }
    }

    // ── Session changes (logout or another account, in this tab or another) ──
    function onSessionChange(userId: string | null) {
      if (userId === sessionUserId) return
      sessionUserId = userId
      // Stop locally only: the source may already be attached to a video.
      for (const rt of runtimes.values()) {
        rt.runId++
        rt.cancelled = true
        stopRun(rt)
        releaseLock(rt)
      }
      runtimes.clear()
      set({ tasks: {} })
    }

    useAuthStore.subscribe(state => onSessionChange(state.user?.id ?? null))
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', event => {
        if (event.key === null || SESSION_STORAGE_KEYS.includes(event.key)) {
          onSessionChange(persistedUserId())
        }
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    return {
      tasks: {},

      enqueue(file, opts) {
        // Another tab may have changed the session without this tab's auth store noticing.
        const storeUserId = useAuthStore.getState().user?.id ?? null
        const userId = storeUserId && storeUserId === sessionUserId ? storeUserId : null
        const fileKey = fileKeyOf(file)

        // One task per file: a second caller joins the running one.
        for (const [id, rt] of runtimes) {
          const task = get().tasks[id]
          if (rt.fileKey !== fileKey || rt.userId !== userId || !task) continue
          if (!UNFINISHED.includes(task.status) && task.status !== 'processing') continue
          if (opts.onSourceReady) {
            rt.listeners.push(opts.onSourceReady)
            if (rt.notifiedSourceId) opts.onSourceReady(rt.notifiedSourceId)
          }
          return id
        }

        const taskId = `video_upload_${Date.now()}_${Math.random().toString(36).slice(2)}`
        set(state => ({
          tasks: {
            ...state.tasks,
            [taskId]: {
              id: taskId,
              label: opts.label,
              filename: file.name,
              fileSize: file.size,
              status: userId ? 'queued' : 'error',
              progress: 0,
              speedText: '—',
              etaText: '—',
              errorMsg: userId ? '' : 'Phiên đăng nhập đã hết, vui lòng đăng nhập lại.',
              sourceId: null,
              resumed: false,
            },
          },
        }))
        if (!userId) return taskId

        runtimes.set(taskId, {
          file,
          fileKey,
          userId,
          runId: 0,
          cancelled: false,
          failedOp: null,
          sourceId: null,
          credentials: null,
          credentialsStale: false,
          resigning: null,
          authRejections: 0,
          upload: null,
          rejectUpload: null,
          releaseLock: null,
          pollTimer: null,
          listeners: opts.onSourceReady ? [opts.onSourceReady] : [],
          notifiedSourceId: null,
          speedSamples: [],
        })
        pump()
        return taskId
      },

      async cancel(taskId) {
        const rt = runtimes.get(taskId)
        const task = get().tasks[taskId]
        if (!rt || !task || task.status === 'cancelled') return
        if (task.status === 'processing' || task.status === 'ready') {
          // The bytes are in and the source may already be attached: only stop watching.
          return get().dismiss(taskId)
        }
        const runId = ++rt.runId
        rt.cancelled = true
        stopRun(rt)
        await abortSource(taskId, rt, runId)
      },

      retry(taskId) {
        const rt = runtimes.get(taskId)
        const task = get().tasks[taskId]
        if (!rt || task?.status !== 'error' || rt.userId !== sessionUserId) return
        if (rt.failedOp === 'cancel') {
          const runId = ++rt.runId
          rt.cancelled = true
          void abortSource(taskId, rt, runId)
          return
        }
        rt.speedSamples = []
        patch(taskId, { status: 'queued', errorMsg: '' })
        pump()
      },

      async dismiss(taskId) {
        const rt = runtimes.get(taskId)
        const task = get().tasks[taskId]
        if (rt && task && UNFINISHED.includes(task.status)) {
          await get().cancel(taskId)
          // A failed DELETE stays visible so it can be retried.
          if (get().tasks[taskId]?.status === 'error') return
        }
        if (rt) {
          rt.runId++
          stopRun(rt)
          releaseLock(rt)
        }
        removeTask(taskId)
        pump()
      },
    }
  },
)

// ─── Selector helpers ─────────────────────────────────────────────────────────
export function selectActiveVideoUploads(tasks: Record<string, VideoUploadTask>): number {
  return Object.values(tasks).filter(t => UNFINISHED.includes(t.status)).length
}
