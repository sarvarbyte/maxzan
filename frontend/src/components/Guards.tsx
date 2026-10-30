import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth'

/** Faqat tizimga kirganlar uchun sahifalar. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, offline, retry } = useAuth()
  if (loading) return <div className="loading" style={{ padding: 24 }}>Yuklanmoqda…</div>
  if (offline)
    return (
      <div className="empty" style={{ paddingTop: 80 }}>
        <b>Server bilan bog'lanib bo'lmadi</b>
        <p>{offline}</p>
        <button className="btn btn-primary" onClick={retry}>Qayta urinish</button>
      </div>
    )
  return user ? children : <Navigate to="/kirish" replace />
}

/** Faqat do'kon egasi uchun sahifalar. Sotuvchi bosh sahifaga qaytariladi (backend ham 403 beradi). */
export function OwnerOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  return user?.role === 'owner' ? children : <Navigate to="/" replace />
}

/** Kirish va ro'yxatdan o'tish: tizimga kirgan bo'lsa bosh sahifaga. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return null
  return user ? <Navigate to="/" replace /> : children
}
