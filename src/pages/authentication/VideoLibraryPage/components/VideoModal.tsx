import {
  EMPTY_VIDEO_SOURCE_PICK,
  VideoSourceUploader,
  type VideoSourcePick,
  type VideoSourceUploaderHandle,
} from '@/components/VideoSourceUpload'
import {
  createVideo,
  getVideo,
  updateVideo,
  type CreateVideoInput,
  type VideoDto,
} from '@/services/Video'
import { listUser } from '@/services/User'
import type { User } from '@/models/User'
import { getApiErrorMessage } from '@/utils/apiResponse'
import { App, Form, Input, InputNumber, Modal, Select } from 'antd'
import { useEffect, useRef, useState } from 'react'

interface Props {
  open: boolean
  video: VideoDto | null
  onClose: () => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  description?: string
  authorId?: string
  durationMinutes?: number
}

export const VideoModal = ({ open, video, onClose, onSuccess }: Props) => {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<FormValues>()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [pick, setPick] = useState<VideoSourcePick>(EMPTY_VIDEO_SOURCE_PICK)
  // The row may be stale (e.g. saved while the source was still processing).
  const [detail, setDetail] = useState<VideoDto | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const uploaderRef = useRef<VideoSourceUploaderHandle>(null)
  const isEditMode = !!video
  const hasNewUpload = !!(pick.taskId || pick.sourceId)
  // Only a detail fetched for this very video counts (the modal is reused across rows).
  const current = detail && detail.id === video?.id ? detail : video
  const blockedReason = hasNewUpload
    ? pick.deliverable
      ? null
      : 'Chờ video tải lên xong để lưu'
    : isEditMode
      ? null
      : 'Vui lòng tải lên video'

  useEffect(() => {
    listUser({ pageSize: 200 })
      .then(data => setUsers(data.items))
      .catch(() => void message.error('Không thể tải danh sách người dùng'))
  }, [message])

  useEffect(() => {
    if (!open) return
    if (video) {
      form.setFieldsValue({
        title: video.title,
        description: video.description ?? undefined,
        authorId: video.authorId ?? undefined,
        durationMinutes: video.durationMinutes,
      })
    } else {
      form.resetFields()
    }
    setDetail(null)
    setPick(EMPTY_VIDEO_SOURCE_PICK)
    if (!video) return
    let stale = false
    getVideo({ id: video.id })
      .then(data => {
        if (!stale) setDetail(data)
      })
      .catch(() => undefined)
    return () => {
      stale = true
    }
  }, [open, video, form])

  const handleSubmit = async (values: FormValues) => {
    if (blockedReason) {
      void message.warning(blockedReason)
      return
    }
    const newSourceId = hasNewUpload ? pick.sourceId : null

    setIsSubmitting(true)
    try {
      if (isEditMode && video) {
        await updateVideo({
          id: video.id,
          title: values.title,
          description: values.description?.trim() || undefined,
          authorId: values.authorId || undefined,
          durationMinutes: values.durationMinutes,
          // Only when the file was replaced; the video keeps its id.
          videoSourceId: newSourceId ?? undefined,
        })
        void message.success('Cập nhật video thành công')
      } else {
        const payload: CreateVideoInput = {
          videoSourceId: newSourceId!,
          title: values.title,
          description: values.description?.trim() || undefined,
          authorId: values.authorId || undefined,
          durationMinutes: values.durationMinutes,
        }
        await createVideo(payload)
        void message.success('Tạo video thành công')
      }
      uploaderRef.current?.release()
      onSuccess()
      onClose()
    } catch (error) {
      void message.error(getApiErrorMessage(error, 'Có lỗi xảy ra. Vui lòng thử lại.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  /** Closing drops an unsaved upload; asks first while its bytes are still being sent. */
  const handleCancel = () => {
    if (isSubmitting) return
    const uploader = uploaderRef.current
    if (!uploader?.hasUpload()) return onClose()
    const discardAndClose = async () => {
      if (await uploader.discard()) onClose()
      else void message.error('Không huỷ được video vừa tải lên, vui lòng thử lại.')
    }
    if (!uploader.isSending()) return void discardAndClose()
    modal.confirm({
      title: 'Huỷ video đang tải lên?',
      content: 'Video chưa được lưu sẽ bị huỷ nếu đóng cửa sổ này.',
      okText: 'Huỷ video và đóng',
      cancelText: 'Tiếp tục tải',
      okButtonProps: { danger: true },
      onOk: discardAndClose,
    })
  }

  const userOptions = users.map(u => ({ label: u.fullName || u.email, value: u.id }))

  return (
    <Modal
      open={open}
      title={isEditMode ? 'Cập nhật video' : 'Thêm video mới'}
      okText={isEditMode ? 'Cập nhật' : 'Tạo mới'}
      cancelText="Huỷ"
      confirmLoading={isSubmitting}
      okButtonProps={{ disabled: !!blockedReason }}
      onOk={() => form.submit()}
      onCancel={handleCancel}
      mask={{ closable: !isSubmitting }}
      closable={!isSubmitting}
      width={640}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleSubmit} className="mt-4">
        <Form.Item label="Video" extra={blockedReason && hasNewUpload ? blockedReason : undefined}>
          <VideoSourceUploader
            ref={uploaderRef}
            label={form.getFieldValue('title') || video?.title || 'Video mới'}
            current={current?.videoSource ?? null}
            legacy={!!current && !current.videoSourceId}
            disabled={isSubmitting}
            onChange={setPick}
          />
        </Form.Item>

        <Form.Item
          name="title"
          label="Tiêu đề"
          rules={[{ required: true, message: 'Vui lòng nhập tiêu đề' }]}
        >
          <Input placeholder="Tiêu đề video" />
        </Form.Item>

        <Form.Item name="description" label="Mô tả">
          <Input.TextArea rows={3} placeholder="Mô tả video (tuỳ chọn)" />
        </Form.Item>

        <Form.Item name="authorId" label="Tác giả">
          <Select
            allowClear
            showSearch
            placeholder="Chọn tác giả"
            options={userOptions}
            filterOption={(input, opt) =>
              (opt?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
          />
        </Form.Item>

        <Form.Item name="durationMinutes" label="Thời lượng (phút)">
          <InputNumber
            min={0}
            style={{ width: '100%' }}
            placeholder="Để trống: tự lấy theo thời lượng video"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
