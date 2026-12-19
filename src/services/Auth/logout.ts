import axiosInstance, { AUTH_COOKIE_REQUEST, getLegacyRefreshToken } from '@/lib/axios'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'

// The session to end is named by the refresh cookie. A session opened by an earlier version of
// the app kept its refresh token in localStorage instead; that one is sent in the body.
export async function logout(): Promise<void> {
  const legacyRefreshToken = getLegacyRefreshToken()
  const res = await axiosInstance.post<ApiDetailResponse<null>>(
    '/auth/logout',
    legacyRefreshToken ? { refreshToken: legacyRefreshToken } : undefined,
    AUTH_COOKIE_REQUEST,
  )
  unwrapDetail(res.data)
}
