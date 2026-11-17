import type { VideoSourceSummary } from '@/services/Video'
import {
  hasResumableUpload,
  uploadSessionEpoch,
  useVideoSourceUploadStore,
  type VideoUploadTask,
} from '@/store/videoSourceUploadStore'
import { InboxOutlined, PlayCircleOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { Alert, App, Button, Progress, Typography, Upload, theme } from 'antd'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { PlaybackPreview } from './PlaybackPreview'
import { VideoSourceStatusTag } from './VideoSourceStatusTag'
import { EMPTY_VIDEO_SOURCE_PICK, type VideoSourcePick } from './videoSourcePick'

const { Text } = Typography

export interface VideoSourceUploaderProps {
  /** Shown in the upload tray. */
  label: string
  /** Source the video already uses (edit mode). */
  current?: VideoSourceSummary | null
  /** A video still on the legacy file storage (no source yet). */
  legacy?: boolean
  /** Locks the controls, e.g. while the form saves. */
  disabled?: boolean
  onChange: (pick: VideoSourcePick) => void
  ref?: Ref<VideoSourceUploaderHandle>
}

/**
 * Lifecycle of the unsaved upload, driven by the form. Unmounting without `release()` (form
 * closed, mode switched, route left) discards it so no unused source stays on the provider.
 */
export interface VideoSourceUploaderHandle {
  /** A new, unsaved upload is held. */
  hasUpload: () => boolean
  /** Its bytes are still being sent (closing would interrupt them). */
  isSending: () => boolean
  /** A video was saved with it: keep the source. */
  release: () => void
  /** Cancels the upload and deletes the source; false when the delete failed. */
  discard: () => Promise<boolean>
}

const SENDING = ['queued', 'preparing', 'uploading', 'completing']

function taskStatusText(task: VideoUploadTask): string {
  switch (task.status) {
    case 'queued':
      return 'Đang chờ lượt tải lên…'
    case 'preparing':
      return 'Đang chuẩn bị…'
    case 'uploading':
      return `${Math.round(task.progress)}% · ${task.speedText} · còn ${task.etaText}`
    case 'completing':
      return 'Đang hoàn tất tải lên…'
    case 'processing':
      return 'Đã tải lên — hệ thống đang xử lý video'
    case 'ready':
      return 'Đã tải lên — video sẵn sàng'
    case 'cancelled':
      return 'Đã huỷ'
    case 'error':
      return task.errorMsg || 'Tải lên thất bại'
  }
}

export function VideoSourceUploader({
  label,
  current,
  legacy,
  disabled,
  onChange,
  ref,
}: VideoSourceUploaderProps) {
  const { message } = App.useApp()
  const { token } = theme.useToken()
  const enqueue = useVideoSourceUploadStore(s => s.enqueue)
  const retry = useVideoSourceUploadStore(s => s.retry)
  const discard = useVideoSourceUploadStore(s => s.discard)

  const [pick, setPick] = useState<VideoSourcePick>(EMPTY_VIDEO_SOURCE_PICK)
  const [filename, setFilename] = useState<string | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const task = useVideoSourceUploadStore(s => (pick.taskId ? s.tasks[pick.taskId] : undefined))

  // Callbacks from the store may arrive after a newer pick; the ref holds the latest one.
  const pickRef = useRef(pick)
  const onChangeRef = useRef(onChange)
  const tokenRef = useRef(0)
  const releasedRef = useRef(false)
  const epochRef = useRef(uploadSessionEpoch())
  const discardRef = useRef(discard)
  useEffect(() => {
    onChangeRef.current = onChange
    discardRef.current = discard
  }, [onChange, discard])

  const commit = (next: VideoSourcePick) => {
    pickRef.current = next
    setPick(next)
    onChangeRef.current(next)
  }

  // Follow the task: bytes delivered → savable; cancelled from the tray → nothing to keep.
  useEffect(() => {
    if (!task) return
    const current = pickRef.current
    if (task.status === 'cancelled') {
      commit(EMPTY_VIDEO_SOURCE_PICK)
      setFilename(null)
      return
    }
    // While the task exists it is the truth: a source that failed encoding is not savable.
    const deliverable = task.status === 'processing' || task.status === 'ready'
    const sourceId = task.sourceId ?? current.sourceId
    if (deliverable !== current.deliverable || sourceId !== current.sourceId) {
      commit({ ...current, sourceId, deliverable })
    }
    // commit only touches refs and state setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.status, task?.sourceId])

  const startUpload = (file: File) => {
    if (!file.type.startsWith('video/')) {
      void message.error('Vui lòng chọn file video.')
      return false
    }
    if (hasResumableUpload(file)) void message.info('Tiếp tục tải lên từ lần trước.')
    const run = ++tokenRef.current
    releasedRef.current = false
    epochRef.current = uploadSessionEpoch()
    pickRef.current = EMPTY_VIDEO_SOURCE_PICK
    const taskId = enqueue(file, {
      label,
      onSourceReady: sourceId => {
        if (tokenRef.current !== run) return
        // A retry after a failed source creates a new one: nothing has arrived for it yet.
        const prev = pickRef.current
        commit({ ...prev, sourceId, deliverable: prev.sourceId === sourceId && prev.deliverable })
      },
    })
    commit({ ...pickRef.current, taskId })
    setFilename(file.name)
    return false // the store uploads; antd must not
  }

  const discardPick = async () => {
    const { taskId, sourceId } = pickRef.current
    if (!taskId && !sourceId) return true
    setDiscarding(true)
    const ok = await discardRef.current({ taskId, sourceId, epoch: epochRef.current })
    setDiscarding(false)
    if (ok) {
      tokenRef.current++
      commit(EMPTY_VIDEO_SOURCE_PICK)
      setFilename(null)
    }
    return ok
  }

  const cancelUpload = async () => {
    if (!(await discardPick())) {
      void message.error('Huỷ video đang tải thất bại, vui lòng thử lại.')
    }
  }

  useImperativeHandle(ref, () => ({
    // A released upload belongs to a saved video: closing the form must leave it alone.
    hasUpload: () => !releasedRef.current && !!(pickRef.current.taskId || pickRef.current.sourceId),
    isSending: () => {
      const id = pickRef.current.taskId
      const status = id ? useVideoSourceUploadStore.getState().tasks[id]?.status : undefined
      return !!status && SENDING.includes(status)
    },
    release: () => {
      releasedRef.current = true
    },
    discard: discardPick,
  }))

  // Unmounted without a save (closed, switched away, route left): drop the unsaved upload.
  useEffect(
    () => () => {
      // Late callbacks (e.g. a retry from the tray) must not reach a form that has moved on.
      tokenRef.current++
      const { taskId, sourceId } = pickRef.current
      if (!releasedRef.current && (taskId || sourceId)) {
        void discardRef.current({ taskId, sourceId, epoch: epochRef.current })
        // The form may outlive this uploader (lesson type switched): it must not keep the pick.
        onChangeRef.current(EMPTY_VIDEO_SOURCE_PICK)
      }
    },
    [],
  )

  const hasNewUpload = !!(pick.taskId || pick.sourceId)

  // ── A new upload in this form ──────────────────────────────────────────────
  if (hasNewUpload) {
    const status = task?.status
    const failed = status === 'error'
    return (
      <div
        className="flex flex-col gap-2 rounded-lg border p-3"
        style={{ borderColor: token.colorBorder }}
      >
        <div className="flex items-center gap-2">
          <VideoCameraOutlined style={{ color: 'var(--color-primary)' }} />
          <Text strong ellipsis className="min-w-0 flex-1">
            {filename ?? task?.filename ?? 'Video mới'}
          </Text>
          {status === 'ready' && pick.sourceId && (
            <Button
              size="small"
              icon={<PlayCircleOutlined />}
              onClick={() => setPreviewId(pick.sourceId)}
            >
              Xem thử
            </Button>
          )}
          {failed && task?.retryable && (
            <Button size="small" disabled={disabled} onClick={() => retry(task.id)}>
              Thử lại
            </Button>
          )}
          <Button
            size="small"
            danger
            disabled={disabled}
            loading={discarding}
            onClick={() => void cancelUpload()}
          >
            Huỷ video này
          </Button>
        </div>
        {task && (status === 'uploading' || status === 'completing') && (
          <Progress
            percent={Math.round(task.progress)}
            size="small"
            showInfo={false}
            strokeColor="var(--color-primary)"
          />
        )}
        <PlaybackPreview sourceId={previewId} onClose={() => setPreviewId(null)} />
        <Text type={failed ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
          {task
            ? taskStatusText(task)
            : pick.deliverable
              ? 'Đã tải lên — hệ thống đang xử lý video'
              : 'Đang tải lên…'}
        </Text>
      </div>
    )
  }

  // ── The source the video already uses ──────────────────────────────────────
  if (current && !replacing) {
    return (
      <div
        className="flex items-center gap-2 rounded-lg border p-3"
        style={{ borderColor: token.colorBorder }}
      >
        <VideoCameraOutlined style={{ color: 'var(--color-primary)' }} />
        <Text ellipsis className="min-w-0 flex-1">
          {current.originalName}
        </Text>
        <VideoSourceStatusTag status={current.status} />
        {current.status === 'READY' && (
          <Button
            size="small"
            icon={<PlayCircleOutlined />}
            onClick={() => setPreviewId(current.id)}
          >
            Xem thử
          </Button>
        )}
        <Button size="small" disabled={disabled} onClick={() => setReplacing(true)}>
          Thay file
        </Button>
        <PlaybackPreview sourceId={previewId} onClose={() => setPreviewId(null)} />
      </div>
    )
  }

  // ── Pick a file ────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-2">
      {legacy && !replacing && (
        <Alert
          type="warning"
          showIcon
          message="Video này chưa có trên hệ thống phát mới. Tải file lên để thay."
        />
      )}
      <Upload.Dragger
        accept="video/*"
        multiple={false}
        showUploadList={false}
        disabled={disabled}
        beforeUpload={startUpload}
        className="rounded-lg"
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="ant-upload-text">Kéo thả hoặc bấm để chọn file video</p>
        <p className="ant-upload-hint">Video được tải thẳng lên hệ thống phát video</p>
      </Upload.Dragger>
      {replacing && (
        <Button type="link" size="small" className="self-start" onClick={() => setReplacing(false)}>
          Giữ file hiện tại
        </Button>
      )}
    </div>
  )
}
