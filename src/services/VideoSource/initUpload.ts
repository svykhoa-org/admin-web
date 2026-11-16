import axiosInstance from '@/lib/axios'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'
import { VIDEO_SOURCE_ENDPOINT } from './types'
import type { UploadCredentials, VideoSourceDto } from './types'

export interface InitUploadInput {
  filename: string
  size: number
  mimeType: string
}

export interface InitUploadOutput {
  source: VideoSourceDto
  upload: UploadCredentials
}

export async function initUpload(input: InitUploadInput): Promise<InitUploadOutput> {
  const response = await axiosInstance.post<ApiDetailResponse<InitUploadOutput>>(
    `${VIDEO_SOURCE_ENDPOINT}/uploads`,
    input,
  )
  return unwrapDetail(response.data)
}
