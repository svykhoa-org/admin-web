import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isStaffRole, type User } from '@/models/User'
import axiosInstance, { AUTH_COOKIE_REQUEST, clearTokens, setAccessToken } from '@/lib/axios'
import { logout as apiLogout } from '@/services/Auth/logout'
import { getProfile } from '@/services/Auth/profile'
import type { ApiDetailResponse } from '@/types/api'
import { ApiResponseError, unwrapDetail } from '@/utils/apiResponse'

interface AuthState {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
}

interface AuthActions {
  login: (payload: { email: string; password: string }) => Promise<void>
  logout: () => Promise<void>
  refreshProfile: () => Promise<void>
  clearAuth: () => void
}

export const useAuthStore = create<AuthState & AuthActions>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,

      login: async payload => {
        set({ isLoading: true })
        try {
          // The refresh token comes back as an HttpOnly cookie, not in the body.
          const res = await axiosInstance.post<
            ApiDetailResponse<{ user: User; accessToken: string }>
          >('/auth/login', payload, AUTH_COOKIE_REQUEST)
          const { user: loginUser, accessToken } = unwrapDetail(res.data)
          setAccessToken(accessToken)
          // Only staff may use the admin panel. UI gate only — the server
          // rejects every admin endpoint for other roles anyway.
          if (!isStaffRole(loginUser.role)) {
            await apiLogout().catch(() => undefined)
            clearTokens()
            throw new ApiResponseError(403, 'Tài khoản không có quyền truy cập trang quản trị')
          }
          const user = await getProfile()
          set({ user, isAuthenticated: true })
        } finally {
          set({ isLoading: false })
        }
      },

      logout: async () => {
        set({ isLoading: true })
        try {
          await apiLogout()
        } finally {
          clearTokens()
          set({ user: null, isAuthenticated: false, isLoading: false })
        }
      },

      // Re-read role/permissions so changes by a super admin show up on reload.
      refreshProfile: async () => {
        if (!get().isAuthenticated) return
        const user = await getProfile()
        set({ user })
      },

      clearAuth: () => {
        clearTokens()
        set({ user: null, isAuthenticated: false })
      },
    }),
    {
      name: 'auth-storage',
      partialize: state => ({ user: state.user }),
      onRehydrateStorage: () => state => {
        if (state) {
          state.isAuthenticated = !!state.user
        }
      },
    },
  ),
)
