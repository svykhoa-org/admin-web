import axiosInstance from '@/lib/axios'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'
import { VIDEO_SOURCE_ENDPOINT } from './types'
import type { VideoSourceDto } from './types'

export interface CompleteUploadInput {
  id: string
}

export interface CompleteUploadOutput {
  source: VideoSourceDto
}

/**
 * Tells the server every byte has reached the provider. Idempotent. Call it only after the
 * upload itself succeeded: the server does not check the provider received the whole file.
 */
export async function completeUpload(input: CompleteUploadInput): Promise<CompleteUploadOutput> {
  const response = await axiosInstance.post<ApiDetailResponse<CompleteUploadOutput>>(
    `${VIDEO_SOURCE_ENDPOINT}/${input.id}/complete`,
  )
  return unwrapDetail(response.data)
}
