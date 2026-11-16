import axiosInstance from '@/lib/axios'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'
import { VIDEO_SOURCE_ENDPOINT } from './types'
import type { UploadCredentials } from './types'

export interface ResignUploadInput {
  id: string
}

export interface ResignUploadOutput {
  upload: UploadCredentials
}

/** Fresh upload credentials; the server answers 409 once the source is past UPLOADING. */
export async function resignUpload(input: ResignUploadInput): Promise<ResignUploadOutput> {
  const response = await axiosInstance.post<ApiDetailResponse<ResignUploadOutput>>(
    `${VIDEO_SOURCE_ENDPOINT}/${input.id}/upload-credentials`,
  )
  return unwrapDetail(response.data)
}
