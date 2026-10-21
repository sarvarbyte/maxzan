import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth'
import { Layout } from './components/Layout'
import { LoginPage, RegisterPage } from './pages/Auth'
import { DashboardPage } from './pages/Dashboard'
import { ProductDetailPage } from './pages/ProductDetail'
import { ProductFormPage } from './pages/ProductForm'
import { ProductsPage } from './pages/Products'
import { ReceiptFormPage, ReceiptsPage } from './pages/Receipts'
import { ReportsPage } from './pages/Reports'
import { SalePage } from './pages/Sale'
import { SettingsPage } from './pages/Settings'
import { StalePage } from './pages/Stale'
import { WarehousesPage } from './pages/Warehouses'
import { StoreProvider } from './store'
import './styles.css'

function RequireAuth({ children }: { children: ReactNode }) {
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

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return null
  return user ? <Navigate to="/" replace /> : children
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/kirish" element={<GuestOnly><LoginPage /></GuestOnly>} />
          <Route path="/royxatdan-otish" element={<GuestOnly><RegisterPage /></GuestOnly>} />
          <Route element={<RequireAuth><StoreProvider><Layout /></StoreProvider></RequireAuth>}>
            <Route index element={<DashboardPage />} />
            <Route path="tovarlar" element={<ProductsPage />} />
            <Route path="tovarlar/yangi" element={<ProductFormPage />} />
            <Route path="tovarlar/:id" element={<ProductDetailPage />} />
            <Route path="tovarlar/:id/tahrirlash" element={<ProductFormPage />} />
            <Route path="kirim" element={<ReceiptsPage />} />
            <Route path="kirim/yangi" element={<ReceiptFormPage />} />
            <Route path="savdo" element={<SalePage />} />
            <Route path="astatka" element={<StalePage />} />
            <Route path="ombor" element={<WarehousesPage />} />
            <Route path="hisobotlar" element={<ReportsPage />} />
            <Route path="sozlamalar" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
}
