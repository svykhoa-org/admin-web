/** Mirrors the server's video source response (no provider ids or raw provider data). */
export type VideoSourceStatus = 'CREATING' | 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED'

export interface VideoSourceDto {
  id: string
  provider: string
  status: VideoSourceStatus
  originalName: string
  mimeType: string
  size: number
  durationSeconds: number | null
  width: number | null
  height: number | null
  errorMessage: string | null
  createdAt: string
  updatedAt: string
}

/** Signed TUS upload: the browser sends `headers` on every request and `metadata` as is. */
export interface TusUploadCredentials {
  protocol: 'tus'
  endpoint: string
  headers: Record<string, string>
  metadata: Record<string, string>
  /** ISO 8601; re-sign before it passes. */
  expiresAt: string
}

export type UploadCredentials = TusUploadCredentials

export interface HlsPlayback {
  type: 'hls'
  url: string
  expiresAt: string
}

export type PlaybackDescriptor = HlsPlayback

export const VIDEO_SOURCE_ENDPOINT = '/video-sources'
