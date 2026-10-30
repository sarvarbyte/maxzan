import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import { GuestOnly, OwnerOnly, RequireAuth } from './components/Guards'
import { Layout } from './components/Layout'
import { LoginPage, RegisterPage } from './pages/Auth'
import { DashboardPage } from './pages/Dashboard'
import { ProductDetailPage } from './pages/ProductDetail'
import { ProductFormPage } from './pages/ProductForm'
import { ProductsPage } from './pages/Products'
import { ReceiptFormPage, ReceiptsPage } from './pages/Receipts'
import { ReorderPage } from './pages/Reorder'
import { ReportsPage } from './pages/Reports'
import { SalePage } from './pages/Sale'
import { CustomersPage } from './pages/Customers'
import { DebtsPage } from './pages/Debts'
import { SettingsPage } from './pages/Settings'
import { StaffPage } from './pages/Staff'
import { StalePage } from './pages/Stale'
import { WarehousesPage } from './pages/Warehouses'
import { StoreProvider } from './store'
import { ToastProvider } from './components/Toast'
import './styles.css'
import { DialogProvider } from './components/Dialog'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <ToastProvider>
      <DialogProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/kirish" element={<GuestOnly><LoginPage /></GuestOnly>} />
          <Route path="/royxatdan-otish" element={<GuestOnly><RegisterPage /></GuestOnly>} />
          <Route element={<RequireAuth><StoreProvider><Layout /></StoreProvider></RequireAuth>}>
            <Route index element={<DashboardPage />} />
            <Route path="tovarlar" element={<ProductsPage />} />
            <Route path="tovarlar/yangi" element={<OwnerOnly><ProductFormPage /></OwnerOnly>} />
            <Route path="tovarlar/:id" element={<ProductDetailPage />} />
            <Route path="tovarlar/:id/tahrirlash" element={<OwnerOnly><ProductFormPage /></OwnerOnly>} />
            <Route path="kirim" element={<OwnerOnly><ReceiptsPage /></OwnerOnly>} />
            <Route path="kirim/yangi" element={<OwnerOnly><ReceiptFormPage /></OwnerOnly>} />
            <Route path="savdo" element={<SalePage />} />
            <Route path="astatka" element={<OwnerOnly><StalePage /></OwnerOnly>} />
            <Route path="buyurtma" element={<OwnerOnly><ReorderPage /></OwnerOnly>} />
            <Route path="ombor" element={<OwnerOnly><WarehousesPage /></OwnerOnly>} />
            <Route path="hisobotlar" element={<OwnerOnly><ReportsPage /></OwnerOnly>} />
            <Route path="nasiya" element={<DebtsPage />} />
            <Route path="mijozlar" element={<CustomersPage />} />
            <Route path="xodimlar" element={<OwnerOnly><StaffPage /></OwnerOnly>} />
            <Route path="sozlamalar" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
      </DialogProvider>
      </ToastProvider>
    </AuthProvider>
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
}
