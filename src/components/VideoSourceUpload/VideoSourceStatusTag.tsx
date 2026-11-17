import type { VideoSourceStatus } from '@/services/VideoSource'
import { Tag } from 'antd'

const STATUS: Record<VideoSourceStatus, { color: string; label: string }> = {
  CREATING: { color: 'processing', label: 'Đang khởi tạo' },
  UPLOADING: { color: 'processing', label: 'Đang tải lên' },
  PROCESSING: { color: 'processing', label: 'Đang xử lý' },
  READY: { color: 'success', label: 'Sẵn sàng' },
  FAILED: { color: 'error', label: 'Lỗi – cần tải lại' },
}

/** Source status of a video; `null` = a legacy video not yet on the video provider. */
export function VideoSourceStatusTag({ status }: { status: VideoSourceStatus | null }) {
  if (!status) return <Tag color="warning">Chưa chuyển</Tag>
  const { color, label } = STATUS[status]
  return <Tag color={color}>{label}</Tag>
}
