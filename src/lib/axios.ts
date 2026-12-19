import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import ENV from '@/constants/env'

// The access token lives in memory only, so it is gone with the tab. The refresh token is an
// HttpOnly cookie set by the API, which page scripts cannot read.
let accessToken: string | null = null

export const getAccessToken = () => accessToken

export const setAccessToken = (token: string | null) => {
  accessToken = token
}

// Sent with every call that sets, uses or clears the refresh cookie. `withCredentials` lets the
// browser attach/store the cookie on this cross-origin call; the header names this app to the
// server and, being a custom header, forces a CORS preflight that other sites cannot pass.
export const AUTH_COOKIE_REQUEST = {
  withCredentials: true,
  headers: { 'x-auth-app': 'admin' },
} as const

// Earlier versions kept both tokens in localStorage. The refresh token left there is traded for
// the cookie on the next refresh, then both keys are removed.
const LEGACY_ACCESS_TOKEN_KEY = 'access_token'
const LEGACY_REFRESH_TOKEN_KEY = 'refresh_token'

export const getLegacyRefreshToken = () => localStorage.getItem(LEGACY_REFRESH_TOKEN_KEY)

const clearLegacyTokens = () => {
  localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY)
  localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY)
}

export const clearTokens = () => {
  accessToken = null
  clearLegacyTokens()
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

// Whether a signed-in user is remembered from an earlier page load.
const hasPersistedUser = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(AUTH_STORE_KEY) ?? 'null') as {
      state?: { user?: unknown }
    } | null
    return !!stored?.state?.user
  } catch {
    return false
  }
}

// Thrown only when the server has definitively ended the session (/auth/refresh answered 4xx). A network error or 5xx during refresh is NOT this: the session may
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
    // An earlier request in this tab already refreshed while we waited: the access token in
    // memory is no longer the one that just got a 401, so reuse it.
    const current = getAccessToken()
    if (current && current !== failedToken) return current

    // The refresh token itself travels in the HttpOnly cookie. A token left in localStorage by an
    // earlier version of the app is sent once in the body, to be traded for that cookie.
    const legacyRefreshToken = getLegacyRefreshToken()

    try {
      // Bare axios so the refresh call itself can't recurse through the interceptor.
      const { data } = await axios.post<{ data: { accessToken: string } }>(
        `${ENV.API_BASE_URL}/auth/refresh`,
        legacyRefreshToken ? { refreshToken: legacyRefreshToken } : {},
        {
          ...AUTH_COOKIE_REQUEST,
          headers: {
            ...AUTH_COOKIE_REQUEST.headers,
            'Content-Type': 'application/json',
            'x-api-key': ENV.API_KEY,
          },
        },
      )
      clearLegacyTokens()
      setAccessToken(data.data.accessToken)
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

axiosInstance.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  // After a reload the user is still remembered but the access token, kept in memory only, is
  // gone: get one from the refresh cookie before the first request goes out.
  const isAuthEndpoint = AUTH_ENDPOINTS.some(path => config.url?.includes(path))
  if (!isAuthEndpoint && !getAccessToken() && hasPersistedUser()) {
    try {
      await refreshOnce(null)
    } catch (refreshError) {
      if (refreshError instanceof SessionExpiredError) {
        endSession()
        return Promise.reject(refreshError)
      }
      // Network trouble: let the request go out as it is and fail on its own.
    }
  }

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
