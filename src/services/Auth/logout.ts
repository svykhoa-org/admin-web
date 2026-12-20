import axiosInstance, { AUTH_COOKIE_REQUEST } from '@/lib/axios'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'

// The server ends the session the access token belongs to and clears the refresh cookie.
export async function logout(): Promise<void> {
  const res = await axiosInstance.post<ApiDetailResponse<null>>(
    '/auth/logout',
    undefined,
    AUTH_COOKIE_REQUEST,
  )
  unwrapDetail(res.data)
}
