import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError, setUnauthorizedHandler, tokens } from './api'
import type { User } from './types'

type AuthResponse = { user: User; access: string; refresh: string }

type AuthState = {
  user: User | null
  loading: boolean
  /** Server javob bermasa (token yaroqli bo'lishi mumkin), foydalanuvchini chiqarib yubormaymiz. */
  offline: string | null
  retry: () => void
  login: (phone: string, password: string) => Promise<void>
  register: (data: { shop_name: string; full_name: string; phone: string; password: string }) => Promise<void>
  logout: () => void
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(Boolean(tokens.access))
  const [offline, setOffline] = useState<string | null>(null)

  const logout = useCallback(() => {
    tokens.clear()
    setUser(null)
  }, [])

  // Faqat asinxron holat o'zgaradi; boshlang'ich "loading" useState'da beriladi.
  const fetchMe = useCallback(() => {
    if (!tokens.access) return
    api<User>('/auth/me/')
      .then(setUser)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) logout()
        else setOffline((e as Error).message || "Server bilan bog'lanib bo'lmadi.")
      })
      .finally(() => setLoading(false))
  }, [logout])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    fetchMe()
  }, [logout, fetchMe])

  const loadMe = () => {
    setLoading(true)
    setOffline(null)
    fetchMe()
  }

  const accept = (data: AuthResponse) => {
    tokens.set(data.access, data.refresh)
    setUser(data.user)
  }

  const value: AuthState = {
    user,
    loading,
    offline,
    retry: loadMe,
    logout,
    login: async (phone, password) => accept(await api<AuthResponse>('/auth/login/', { method: 'POST', body: { phone, password } })),
    register: async (data) => accept(await api<AuthResponse>('/auth/register/', { method: 'POST', body: data })),
    refresh: async () => setUser(await api<User>('/auth/me/')),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth AuthProvider ichida ishlatilishi kerak')
  return ctx
}
