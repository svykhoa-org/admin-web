import {
  selectActiveVideoUploads,
  useVideoSourceUploadStore,
  type VideoUploadStatus,
  type VideoUploadTask,
} from '@/store/videoSourceUploadStore'
import {
  CheckCircleFilled,
  CloseCircleFilled,
  CloseOutlined,
  DownOutlined,
  ExclamationCircleFilled,
  LoadingOutlined,
  ReloadOutlined,
  StopOutlined,
  UpOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons'
import { App, Button, Progress, Tooltip, Typography, theme } from 'antd'
import { useEffect, useRef, useState } from 'react'

const { Text } = Typography

// Statuses whose bytes are still on their way: leaving the page would interrupt them.
const SENDING: VideoUploadStatus[] = ['queued', 'preparing', 'uploading', 'completing']

function StatusIcon({ status }: { status: VideoUploadStatus }) {
  if (status === 'ready') return <CheckCircleFilled style={{ color: 'var(--color-success)' }} />
  if (status === 'error') return <CloseCircleFilled style={{ color: 'var(--color-danger)' }} />
  if (status === 'cancelled')
    return <ExclamationCircleFilled style={{ color: 'var(--color-warning)' }} />
  if (status === 'processing') return <LoadingOutlined style={{ color: 'var(--color-primary)' }} />
  return <VideoCameraOutlined style={{ color: 'var(--color-primary)' }} />
}

function statusLabel(task: VideoUploadTask): string {
  switch (task.status) {
    case 'queued':
      return 'Đang chờ…'
    case 'preparing':
      return task.resumed ? 'Đang tiếp tục lần tải trước…' : 'Đang chuẩn bị…'
    case 'uploading':
      return `${task.speedText} · còn ${task.etaText}`
    case 'completing':
      return 'Đang hoàn tất…'
    case 'processing':
      return 'Đang xử lý video'
    case 'ready':
      return 'Sẵn sàng'
    case 'cancelled':
      return 'Đã huỷ'
    case 'error':
      return task.errorMsg || 'Lỗi'
  }
}

function TaskRow({ task }: { task: VideoUploadTask }) {
  const cancel = useVideoSourceUploadStore(s => s.cancel)
  const retry = useVideoSourceUploadStore(s => s.retry)
  const dismiss = useVideoSourceUploadStore(s => s.dismiss)
  const sending = SENDING.includes(task.status)
  const { token } = theme.useToken()

  return (
    <div
      className="flex flex-col gap-1 border-b px-3 py-2 last:border-0"
      style={{ borderColor: token.colorBorderSecondary }}
    >
      <div className="flex items-center gap-2">
        <StatusIcon status={task.status} />
        <div className="min-w-0 flex-1">
          <Tooltip title={task.label !== task.filename ? task.filename : undefined}>
            <Text
              ellipsis
              strong={sending}
              style={{ fontSize: 12, display: 'block', lineHeight: '1.4' }}
            >
              {task.label}
            </Text>
          </Tooltip>
          <Text type="secondary" ellipsis style={{ fontSize: 11, display: 'block' }}>
            {statusLabel(task)}
          </Text>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {sending && (
            <Tooltip title="Huỷ tải lên">
              <Button
                type="text"
                size="small"
                icon={<StopOutlined />}
                danger
                onClick={() => void cancel(task.id)}
                style={{ padding: '0 4px' }}
              />
            </Tooltip>
          )}
          {task.status === 'error' && task.retryable && (
            <Tooltip title="Thử lại">
              <Button
                type="text"
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => retry(task.id)}
                style={{ padding: '0 4px' }}
              />
            </Tooltip>
          )}
          {!sending && (
            <Tooltip title="Ẩn">
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined />}
                onClick={() => void dismiss(task.id)}
                style={{ padding: '0 4px' }}
              />
            </Tooltip>
          )}
        </div>
      </div>
      {(task.status === 'uploading' || task.status === 'completing') && (
        <Progress
          percent={Math.round(task.progress)}
          size="small"
          showInfo={false}
          strokeColor="var(--color-primary)"
          style={{ margin: 0 }}
        />
      )}
    </div>
  )
}

/** Global tray of video uploads to the video provider (mounted once in the app layout). */
export function VideoSourceUploadTray() {
  const { notification } = App.useApp()
  const tasks = useVideoSourceUploadStore(s => s.tasks)
  const dismiss = useVideoSourceUploadStore(s => s.dismiss)
  const taskList = Object.values(tasks)
  const activeCount = selectActiveVideoUploads(tasks)
  const sendingCount = taskList.filter(t => SENDING.includes(t.status)).length
  const [collapsed, setCollapsed] = useState(false)
  const { token } = theme.useToken()

  // Notify on transitions out of an in-flight state.
  const prevStatusRef = useRef<Record<string, VideoUploadStatus>>({})
  useEffect(() => {
    const prev = prevStatusRef.current
    for (const task of Object.values(tasks)) {
      const before = prev[task.id]
      if (!before || before === task.status) continue
      if (task.status === 'ready') {
        notification.success({ message: 'Video đã sẵn sàng', description: task.label })
      } else if (task.status === 'error') {
        notification.error({
          message: 'Tải video thất bại',
          description: `${task.label}: ${task.errorMsg}`,
        })
      }
    }
    prevStatusRef.current = Object.fromEntries(Object.values(tasks).map(t => [t.id, t.status]))
  }, [tasks, notification])

  // Auto-hide cancelled rows when collapsed. Ready rows stay until hidden by hand.
  // Keyed on the cancelled ids only, so progress of other uploads does not restart the countdown.
  const cancelledKey = Object.values(tasks)
    .filter(t => t.status === 'cancelled')
    .map(t => t.id)
    .join(',')
  useEffect(() => {
    if (!collapsed || !cancelledKey) return
    const timer = setTimeout(() => cancelledKey.split(',').forEach(id => void dismiss(id)), 8000)
    return () => clearTimeout(timer)
  }, [collapsed, cancelledKey, dismiss])

  // Leaving the page interrupts uploads that are still sending bytes.
  useEffect(() => {
    if (sendingCount === 0) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [sendingCount])

  if (taskList.length === 0) return null

  return (
    <div
      data-testid="video-upload-tray"
      className="fixed right-6 bottom-6 w-80 overflow-hidden rounded-lg border shadow-sm"
      style={{ zIndex: 1050, borderColor: token.colorBorder, background: token.colorBgContainer }}
    >
      <div
        className="flex cursor-pointer items-center justify-between px-3 py-2"
        style={{ background: token.colorFillQuaternary }}
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex items-center gap-2">
          <VideoCameraOutlined style={{ color: 'var(--color-primary)' }} />
          <Text strong style={{ fontSize: 13 }}>
            {activeCount > 0 ? `Đang tải video (${activeCount})` : 'Tải video'}
          </Text>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="text"
            size="small"
            icon={collapsed ? <UpOutlined /> : <DownOutlined />}
            style={{ padding: '0 4px' }}
            onClick={e => {
              e.stopPropagation()
              setCollapsed(c => !c)
            }}
          />
          {sendingCount === 0 && (
            <Button
              type="text"
              size="small"
              icon={<CloseOutlined />}
              style={{ padding: '0 4px' }}
              onClick={e => {
                e.stopPropagation()
                taskList.forEach(t => void dismiss(t.id))
              }}
            />
          )}
        </div>
      </div>
      {!collapsed && (
        <div
          className="border-t"
          style={{ borderColor: token.colorBorderSecondary, maxHeight: 320, overflowY: 'auto' }}
        >
          {taskList.map(task => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      )}
    </div>
  )
}
