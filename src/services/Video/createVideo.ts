import axiosInstance from '@/lib/axios'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'
import type { VideoSourceStatus } from '@/services/VideoSource'

const VIDEO_ENDPOINT = '/videos'

export interface VideoTag {
  id: string
  name: string
  color: string | null
}

/** What the library shows of a video's source (no provider details). */
export interface VideoSourceSummary {
  id: string
  status: VideoSourceStatus
  durationSeconds: number | null
  originalName: string
}

export interface VideoDto {
  id: string
  authorId: string | null
  /** Legacy file storage; set only on videos not yet moved to the video provider. */
  assetId: string | null
  videoSourceId: string | null
  videoSource: VideoSourceSummary | null
  title: string
  description: string | null
  tags: VideoTag[] | null
  durationMinutes: number
}

export interface CreateVideoInput {
  videoSourceId: string
  authorId?: string
  title: string
  description?: string
  tags?: Pick<VideoTag, 'id'>[]
  durationMinutes?: number
}

export type CreateVideoOutput = VideoDto

export async function createVideo(input: CreateVideoInput): Promise<CreateVideoOutput> {
  const response = await axiosInstance.post<ApiDetailResponse<CreateVideoOutput>>(
    VIDEO_ENDPOINT,
    input,
  )
  return unwrapDetail(response.data)
}
