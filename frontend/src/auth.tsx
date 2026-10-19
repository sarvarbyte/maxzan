import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler, tokens } from './api'
import type { User } from './types'

type AuthResponse = { user: User; access: string; refresh: string }

type AuthState = {
  user: User | null
  loading: boolean
  login: (phone: string, password: string) => Promise<void>
  register: (data: { shop_name: string; full_name: string; phone: string; password: string }) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(Boolean(tokens.access))

  const logout = useCallback(() => {
    tokens.clear()
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    if (!tokens.access) return
    api<User>('/auth/me/')
      .then(setUser)
      .catch(logout)
      .finally(() => setLoading(false))
  }, [logout])

  const accept = (data: AuthResponse) => {
    tokens.set(data.access, data.refresh)
    setUser(data.user)
  }

  const value: AuthState = {
    user,
    loading,
    logout,
    login: async (phone, password) => accept(await api<AuthResponse>('/auth/login/', { method: 'POST', body: { phone, password } })),
    register: async (data) => accept(await api<AuthResponse>('/auth/register/', { method: 'POST', body: data })),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth AuthProvider ichida ishlatilishi kerak')
  return ctx
}
