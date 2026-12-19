import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import ENV from '@/constants/env'

const ACCESS_TOKEN_KEY = 'access_token'
const REFRESH_TOKEN_KEY = 'refresh_token'

export const getAccessToken = () => localStorage.getItem(ACCESS_TOKEN_KEY)
export const getRefreshToken = () => localStorage.getItem(REFRESH_TOKEN_KEY)

export const setTokens = (access: string, refresh: string) => {
  localStorage.setItem(ACCESS_TOKEN_KEY, access)
  localStorage.setItem(REFRESH_TOKEN_KEY, refresh)
}

export const clearTokens = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

const axiosInstance = axios.create({
  baseURL: ENV.API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': ENV.API_KEY,
  },
})

// Auth endpoints return 401/403 for genuine credential / refresh-token failures, not an expired
// access token — never run the refresh-and-retry flow for them (else a wrong-password login 401
// would fire a spurious POST /auth/refresh with a null token → 400 refreshToken should not be empty).
const AUTH_ENDPOINTS = ['/auth/login', '/auth/refresh', '/auth/logout']

// The persisted auth store (zustand, src/store/authStore.ts). Named here rather than imported:
// the store imports this module.
const AUTH_STORE_KEY = 'auth-storage'

const REFRESH_LOCK = 'auth-refresh'

// Thrown only when the server has definitively ended the session (no refresh token, or
// /auth/refresh answered 4xx). A network error or 5xx during refresh is NOT this: the session may
// still be valid, so it must not sign the user out.
class SessionExpiredError extends Error {}

// One refresh at a time across every tab of this origin (Web Locks API). The refresh token rotates
// on each use, so two tabs refreshing in parallel would leave the loser holding a dead token.
// Falls back to running unlocked where the API is unavailable.
const withRefreshLock = <T>(run: () => Promise<T>): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? (navigator.locks.request(REFRESH_LOCK, run) as Promise<T>)
    : run()

const refreshAccessToken = (failedToken: string | null): Promise<string> =>
  withRefreshLock(async () => {
    // Another tab (or an earlier request in this one) already refreshed while we waited: the
    // stored access token is no longer the one that just got a 401, so reuse it.
    const stored = getAccessToken()
    if (stored && stored !== failedToken) return stored

    // No refresh token → not authenticated; don't POST a null token (server rejects it 400).
    const refreshToken = getRefreshToken()
    if (!refreshToken) throw new SessionExpiredError()

    try {
      // Bare axios so the refresh call itself can't recurse through the interceptor.
      const { data } = await axios.post<{ data: { accessToken: string; refreshToken: string } }>(
        `${ENV.API_BASE_URL}/auth/refresh`,
        { refreshToken },
        { headers: { 'Content-Type': 'application/json', 'x-api-key': ENV.API_KEY } },
      )
      setTokens(data.data.accessToken, data.data.refreshToken)
      return data.data.accessToken
    } catch (refreshError) {
      const status = axios.isAxiosError(refreshError) ? refreshError.response?.status : undefined
      if (status && status >= 400 && status < 500) throw new SessionExpiredError()
      throw refreshError
    }
  })

// All concurrent 401s in this tab share one refresh.
let refreshInFlight: { failedToken: string | null; promise: Promise<string> } | null = null

const refreshOnce = (failedToken: string | null): Promise<string> => {
  if (refreshInFlight?.failedToken === failedToken) return refreshInFlight.promise
  const promise = refreshAccessToken(failedToken).finally(() => {
    if (refreshInFlight?.promise === promise) refreshInFlight = null
  })
  refreshInFlight = { failedToken, promise }
  return promise
}

// Drops the tokens and the persisted user (so a reload does not show a signed-in shell) and goes
// to the login page.
const endSession = () => {
  clearTokens()
  localStorage.removeItem(AUTH_STORE_KEY)
  if (!window.location.pathname.startsWith('/login')) window.location.href = '/login'
}

axiosInstance.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (config.data instanceof FormData) {
    if (typeof config.headers?.set === 'function') {
      config.headers.set('Content-Type', undefined)
    } else if (config.headers) {
      delete (config.headers as Record<string, string>)['Content-Type']
    }
  }

  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

axiosInstance.interceptors.response.use(
  res => res,
  async (error: unknown) => {
    const err = error as AxiosError & {
      config: InternalAxiosRequestConfig & { _retry?: boolean }
    }
    const original = err.config

    const isAuthEndpoint = AUTH_ENDPOINTS.some(path => original?.url?.includes(path))
    if (err.response?.status !== 401 || original?._retry || isAuthEndpoint) {
      return Promise.reject(error)
    }

    original._retry = true

    const sentAuth = original.headers.Authorization
    const failedToken = typeof sentAuth === 'string' ? sentAuth.replace(/^Bearer /, '') : null

    try {
      const token = await refreshOnce(failedToken)
      original.headers.Authorization = `Bearer ${token}`
      return axiosInstance(original)
    } catch (refreshError) {
      // Only a definitive answer from the server ends the session; a network error or 5xx leaves
      // it in place and the request simply fails.
      if (refreshError instanceof SessionExpiredError) endSession()
      return Promise.reject(error)
    }
  },
)

export default axiosInstance
