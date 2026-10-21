import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { phone } from '../format'
import { useStore } from '../store'
import type { StaleResponse } from '../types'
import { Icon } from './Icon'

const NAV = [
  { to: '/', label: 'Bosh sahifa', icon: 'home', end: true },
  { to: '/savdo', label: 'Savdo', icon: 'cart' },
  { to: '/tovarlar', label: 'Tovarlar', icon: 'box' },
  { to: '/kirim', label: 'Kirim', icon: 'inbox' },
  { to: '/astatka', label: 'Astatka', icon: 'clock', badge: true },
  { to: '/ombor', label: 'Ombor', icon: 'store' },
  { to: '/hisobotlar', label: 'Hisobotlar', icon: 'chart' },
  { to: '/sozlamalar', label: 'Sozlamalar', icon: 'settings' },
]
const SOON = [{ label: 'Nasiya', icon: 'wallet' }]
const MOBILE = ['/', '/savdo', '/tovarlar', '/astatka']

export function StoreSelect({ compact = false }: { compact?: boolean }) {
  const { warehouses, selected, setSelected } = useStore()
  if (warehouses.length < 2) return null
  return (
    <label className={`store-select ${compact ? 'compact' : ''}`}>
      <Icon name="store" size={18} />
      <select value={selected ?? ''} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : null)} aria-label="Do'kon">
        <option value="">Barcha do'konlar</option>
        {warehouses.map((w) => (
          <option key={w.id} value={w.id}>{w.name}</option>
        ))}
      </select>
    </label>
  )
}

export function Layout() {
  const { user, logout } = useAuth()
  const { param } = useStore()
  const location = useLocation()
  const [staleCount, setStaleCount] = useState<number | null>(null)
  const [sheet, setSheet] = useState(false)

  useEffect(() => {
    api<StaleResponse>(`/stale/?${param}`).then((r) => setStaleCount(r.summary.count), () => {})
  }, [param, location.pathname])

  const collapsed = location.pathname.startsWith('/savdo')

  return (
    <div className={`app ${collapsed ? 'collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <img src="/icon.svg" alt="" /> <span>Maxzan</span>
        </div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="nav-link" title={n.label}>
            <Icon name={n.icon} /> <span>{n.label}</span>
            {n.badge && staleCount ? <em className="nav-badge">{staleCount}</em> : null}
          </NavLink>
        ))}
        {SOON.map((n) => (
          <span key={n.label} className="nav-link soon" title={`${n.label}: tez orada`}>
            <Icon name={n.icon} /> <span>{n.label}</span> <small>tez orada</small>
          </span>
        ))}
        <div className="sidebar-foot">
          <b>{user?.shop.name}</b>
          <span>{user && phone(user.phone)}</span>
          <button onClick={logout}>
            <Icon name="logout" size={16} /> <span>Chiqish</span>
          </button>
        </div>
      </aside>

      <header className="topbar">
        <div className="brand">
          <img src="/icon.svg" alt="" /> Maxzan
        </div>
        <StoreSelect compact />
      </header>

      <main className="main">
        <Outlet />
      </main>

      <nav className="bottom-nav">
        {NAV.filter((n) => MOBILE.includes(n.to)).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setSheet(false)}>
            <Icon name={n.icon} size={22} />
            {n.label === 'Bosh sahifa' ? 'Bosh' : n.label}
            {n.badge && staleCount ? <em className="nav-badge">{staleCount}</em> : null}
          </NavLink>
        ))}
        <button className={sheet ? 'active' : ''} onClick={() => setSheet(!sheet)}>
          <Icon name="menu" size={22} />
          Yana
        </button>
      </nav>

      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            {NAV.filter((n) => !MOBILE.includes(n.to)).map((n) => (
              <NavLink key={n.to} to={n.to} className="sheet-link" onClick={() => setSheet(false)}>
                <Icon name={n.icon} /> {n.label}
              </NavLink>
            ))}
            <button className="sheet-link" onClick={logout}>
              <Icon name="logout" /> Chiqish
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
