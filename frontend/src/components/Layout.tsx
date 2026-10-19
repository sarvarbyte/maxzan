import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth'
import { phone } from '../format'
import { Icon } from './Icon'

const NAV = [
  { to: '/', label: 'Bosh sahifa', short: 'Bosh', icon: 'home', end: true },
  { to: '/tovarlar', label: 'Tovarlar', short: 'Tovarlar', icon: 'box' },
  { to: '/kirim', label: 'Kirim', short: 'Kirim', icon: 'inbox' },
  { to: '/sozlamalar', label: 'Sozlamalar', short: 'Sozlama', icon: 'settings' },
]
const SOON = [
  { label: 'Savdo', icon: 'cart' },
  { label: 'Astatka', icon: 'clock' },
]

export function Layout() {
  const { user, logout } = useAuth()
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img src="/icon.svg" alt="" /> Maxzan
        </div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
            <Icon name={n.icon} /> {n.label}
          </NavLink>
        ))}
        {SOON.map((n) => (
          <span key={n.label} className="nav-link soon">
            <Icon name={n.icon} /> {n.label} <small>tez orada</small>
          </span>
        ))}
        <div className="sidebar-foot">
          <b>{user?.shop.name}</b>
          {user && phone(user.phone)}
          <br />
          <button onClick={logout}>Chiqish</button>
        </div>
      </aside>

      <header className="topbar">
        <div className="brand">
          <img src="/icon.svg" alt="" /> Maxzan
        </div>
        <button onClick={logout}>Chiqish</button>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <nav className="bottom-nav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <Icon name={n.icon} size={22} />
            {n.short}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
