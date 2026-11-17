import { getVideoSource } from '@/services/VideoSource'
import { getApiErrorMessage } from '@/utils/apiResponse'
import { Alert, Modal, Spin, theme } from 'antd'
import { useEffect, useRef, useState } from 'react'

const HLS_MIME = 'application/vnd.apple.mpegurl'

/** Plays the signed HLS preview of a READY source (native HLS on Safari, hls.js elsewhere). */
function PreviewPlayer({ sourceId }: { sourceId: string }) {
  const { token } = theme.useToken()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let cancelled = false
    let destroy: (() => void) | null = null
    const failed = () => !cancelled && setError('Không phát được bản xem thử.')

    void (async () => {
      try {
        const { playback } = await getVideoSource({ id: sourceId })
        if (cancelled) return
        if (!playback) return setError('Video chưa sẵn sàng để xem thử.')
        video.addEventListener('error', failed)
        if (video.canPlayType(HLS_MIME)) {
          video.src = playback.url
          return
        }
        // Loaded on demand: hls.js is only needed when someone opens a preview.
        const { default: Hls } = await import('hls.js')
        if (cancelled) return
        if (!Hls.isSupported()) return setError('Trình duyệt không hỗ trợ phát video HLS.')
        const hls = new Hls()
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) failed()
        })
        hls.loadSource(playback.url)
        hls.attachMedia(video)
        destroy = () => hls.destroy()
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Không tải được bản xem thử.'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
      destroy?.()
      video.removeEventListener('error', failed)
      video.removeAttribute('src')
      video.load()
    }
  }, [sourceId])

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert type="error" showIcon message={error} />}
      <Spin spinning={loading}>
        <video
          ref={videoRef}
          data-testid="video-source-preview"
          controls
          autoPlay
          muted
          playsInline
          className="w-full rounded-lg"
          style={{ maxHeight: 480, background: token.colorBgSpotlight }}
        />
      </Spin>
    </div>
  )
}

export function PlaybackPreview({
  sourceId,
  onClose,
}: {
  sourceId: string | null
  onClose: () => void
}) {
  return (
    <Modal
      open={!!sourceId}
      title="Xem thử video"
      footer={null}
      width={800}
      onCancel={onClose}
      destroyOnHidden
    >
      {sourceId && <PreviewPlayer sourceId={sourceId} />}
    </Modal>
  )
}
