import axiosInstance from '@/lib/axios'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'
import { VIDEO_SOURCE_ENDPOINT } from './types'
import type { PlaybackDescriptor, VideoSourceDto } from './types'

export interface GetVideoSourceInput {
  id: string
}

export interface GetVideoSourceOutput {
  source: VideoSourceDto
  /** Signed preview, only once the source is READY. */
  playback: PlaybackDescriptor | null
}

export async function getVideoSource(input: GetVideoSourceInput): Promise<GetVideoSourceOutput> {
  const response = await axiosInstance.get<ApiDetailResponse<GetVideoSourceOutput>>(
    `${VIDEO_SOURCE_ENDPOINT}/${input.id}`,
  )
  return unwrapDetail(response.data)
}
