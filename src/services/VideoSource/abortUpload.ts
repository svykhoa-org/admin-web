import axiosInstance from '@/lib/axios'
import { VIDEO_SOURCE_ENDPOINT } from './types'

export interface AbortUploadInput {
  id: string
}

/**
 * Deletes the source and its provider video. Answers 409 while a video uses the source; safe to
 * call again to retry the provider cleanup.
 */
export async function abortUpload(input: AbortUploadInput): Promise<void> {
  await axiosInstance.delete(`${VIDEO_SOURCE_ENDPOINT}/${input.id}`)
}
