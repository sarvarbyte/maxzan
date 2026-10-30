import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { initials, phone } from '../format'
import { useStore } from '../store'
import type { Dashboard } from '../types'
import { Assistant } from './Assistant'
import { CommandPalette } from './CommandPalette'
import { Icon } from './Icon'
import { Logo } from './Logo'

type NavItem = { to: string; label: string; icon: string; end?: boolean; badge?: boolean }

const MAIN: NavItem[] = [
  { to: '/', label: 'Bosh sahifa', icon: 'home', end: true },
  { to: '/tovarlar', label: 'Tovarlar', icon: 'box' },
  { to: '/kirim', label: 'Kirim', icon: 'inbox' },
  { to: '/savdo', label: 'Savdo', icon: 'cart' },
  { to: '/ombor', label: 'Ombor', icon: 'store' },
  { to: '/astatka', label: 'Astatka', icon: 'clock', badge: true },
  { to: '/buyurtma', label: 'Buyurtma rejasi', icon: 'zap' },
  { to: '/hisobotlar', label: 'Hisobotlar', icon: 'chart' },
  { to: '/nasiya', label: 'Nasiya', icon: 'wallet' },
  { to: '/mijozlar', label: 'Mijozlar', icon: 'users' },
  { to: '/xodimlar', label: 'Xodimlar', icon: 'badge' },
]
const SOON: { label: string; icon: string }[] = []
const SETTINGS: NavItem = { to: '/sozlamalar', label: 'Sozlamalar', icon: 'settings' }
const MOBILE = ['/', '/savdo', '/tovarlar', '/astatka']
/** Sotuvchi ko'radigan sahifalar (qolganlari faqat egasi uchun). */
const SELLER_PAGES = ['/', '/tovarlar', '/savdo', '/nasiya', '/mijozlar']
const ROLE = { owner: 'Do\'kon egasi', seller: 'Sotuvchi' }

export function StoreSelect({ compact = false }: { compact?: boolean }) {
  const { warehouses, selected, setSelected } = useStore()
  if (warehouses.length < 2) return null
  return (
    <label className={`store-select ${compact ? 'compact' : ''}`}>
      <Icon name="store" size={18} />
      <span className="sr-only">Do'kon</span>
      <select value={selected ?? ''} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Barcha do'konlar</option>
        {warehouses.map((w) => (
          <option key={w.id} value={w.id}>{w.name}</option>
        ))}
      </select>
    </label>
  )
}

const ATTENTION_ICON = { low: 'box', stale: 'tag', credit: 'wallet' } as const

function Notifications({ items }: { items: Dashboard['attention'] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="icon-round" aria-label={`Bildirishnomalar: ${items.length} ta`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="bell" />
        {items.length > 0 && <span className="dot" aria-hidden="true">{items.length}</span>}
      </button>
      {open && (
        <div className="popover" role="menu">
          {items.length === 0 && <p className="sub" style={{ padding: 10, margin: 0 }}>Yangi bildirishnoma yo'q.</p>}
          {items.map((a) => (
            <Link key={a.kind} to={a.link} role="menuitem" onClick={() => setOpen(false)}>
              <span className={`ico ico-${a.kind}`} style={{ width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center' }}>
                <Icon name={ATTENTION_ICON[a.kind]} size={18} />
              </span>
              <span>
                <b style={{ display: 'block', fontSize: 14 }}>{a.text}</b>
                <small style={{ color: 'var(--green)', fontWeight: 600 }}>{a.action} →</small>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function UserMenu({ name, role, shop, owner, onLogout }: { name: string; role: string; shop: string; owner: boolean; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="user-chip" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{initials(name)}</span>
        <span style={{ textAlign: 'left' }}>
          <b style={{ fontSize: 14 }}>{name}</b>
          <small>{role}</small>
        </span>
        <Icon name="down" size={16} />
      </button>
      {open && (
        <div className="popover" role="menu" style={{ width: 240 }}>
          <div className="sub" style={{ padding: '6px 10px 8px' }}>{shop}</div>
          <Link to="/sozlamalar" role="menuitem" onClick={() => setOpen(false)}><Icon name="settings" size={18} /> Sozlamalar</Link>
          {owner && <Link to="/hisobotlar" role="menuitem" onClick={() => setOpen(false)}><Icon name="chart" size={18} /> Hisobotlar</Link>}
          <button className="popover-item" role="menuitem" onClick={onLogout}><Icon name="logout" size={18} /> Chiqish</button>
        </div>
      )}
    </div>
  )
}

export function Layout() {
  const { user, logout } = useAuth()
  const { param } = useStore()
  const owner = user?.role === 'owner'
  const main = owner ? MAIN : MAIN.filter((n) => SELLER_PAGES.includes(n.to))
  const location = useLocation()
  const [summary, setSummary] = useState<Dashboard | null>(null)
  const [sheet, setSheet] = useState(false)
  const [palette, setPalette] = useState(false)
  const [aiPinned, setAiPinned] = useState(false)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    api<Dashboard>(`/dashboard/?${param}`).then(setSummary, () => {})
  }, [param])

  // Ctrl+K / Cmd+K: tezkor qidiruv
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Sahifa almashganda tepaga chiqamiz va sarlavhani o'zgartiramiz.
  useEffect(() => {
    window.scrollTo({ top: 0 })
    const item = [...MAIN, SETTINGS].find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))
    document.title = item ? `${item.label} · Maxzan` : 'Maxzan'
  }, [location.pathname])

  const staleCount = summary?.stale.count ?? 0
  const collapsed = location.pathname.startsWith('/savdo')
  const link = (n: NavItem) => (
    <NavLink key={n.to} to={n.to} end={n.end} className="nav-link" title={n.label}>
      <Icon name={n.icon} /> <span>{n.label}</span>
      {n.badge && staleCount ? <em className="nav-badge" aria-label={`${staleCount} ta xavfli tovar`}>{staleCount}</em> : null}
    </NavLink>
  )

  return (
    <div className={`app ${collapsed ? 'collapsed' : ''} ${aiPinned && !collapsed ? 'ai-pinned' : ''}`}>
      <a href="#main" className="skip-link">Asosiy qismga o'tish</a>

      <aside className="sidebar" aria-label="Asosiy menyu">
        <Link to="/" className="brand" aria-label="Maxzan, bosh sahifa">
          <Logo size={36} light />
        </Link>
        <nav aria-label="Bo'limlar" style={{ display: 'contents' }}>
          {main.map(link)}
          {SOON.length > 0 && <div className="nav-section"><span>Tez orada</span></div>}
          {SOON.map((n) => (
            <span key={n.label} className="nav-link soon" title={`${n.label}: tez orada`} aria-disabled="true">
              <Icon name={n.icon} /> <span>{n.label}</span>
            </span>
          ))}
          <div style={{ height: 8 }} />
          {link(SETTINGS)}
        </nav>
        <div className="sidebar-foot">
          <div className="pro-row"><Icon name="crown" size={18} /> <span><b>Pro</b> tarif · sinov</span></div>
          <b>{user?.shop.name}</b>
          <span>{user && phone(user.phone)}</span>
          <button onClick={logout} aria-label="Chiqish">
            <Icon name="logout" size={16} /> <span>Chiqish</span>
          </button>
        </div>
      </aside>

      <header className="topbar">
        <Link to="/" aria-label="Maxzan, bosh sahifa"><Logo size={30} light /></Link>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="icon-round" style={{ background: 'transparent', borderColor: 'rgba(255,255,255,.18)', color: '#fff', width: 40, height: 40 }} aria-label="Qidirish" onClick={() => setPalette(true)}>
            <Icon name="search" size={18} />
          </button>
          <StoreSelect compact />
        </div>
      </header>

      <main className="main" id="main" ref={mainRef} tabIndex={-1}>
        <div className="desk-top">
          <button className="search-btn" onClick={() => setPalette(true)} aria-keyshortcuts="Control+K">
            <Icon name="search" size={18} /> <span>Tovar, sahifa yoki amal qidirish…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="spacer" />
          <Notifications items={summary?.attention ?? []} />
          <UserMenu name={user?.full_name || 'Foydalanuvchi'} role={user ? ROLE[user.role] : ''} shop={user?.shop.name ?? ''} owner={owner} onLogout={logout} />
        </div>
        <div className="page" key={location.pathname}>
          <Outlet />
        </div>
      </main>

      <nav className="bottom-nav" aria-label="Pastki menyu">
        {main.filter((n) => MOBILE.includes(n.to)).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setSheet(false)}>
            <Icon name={n.icon} size={22} />
            {n.label === 'Bosh sahifa' ? 'Bosh' : n.label}
            {n.badge && staleCount ? <em className="nav-badge" aria-hidden="true">{staleCount}</em> : null}
          </NavLink>
        ))}
        <button className={sheet ? 'active' : ''} onClick={() => setSheet(!sheet)} aria-expanded={sheet} aria-controls="more-sheet">
          <Icon name="menu" size={22} />
          Yana
        </button>
      </nav>

      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(false)}>
          <div className="sheet" id="more-sheet" role="dialog" aria-label="Boshqa bo'limlar" onClick={(e) => e.stopPropagation()}>
            {[...main, SETTINGS].filter((n) => !MOBILE.includes(n.to)).map((n) => (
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

      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      {!collapsed && owner && <Assistant onPinnedChange={setAiPinned} />}
    </div>
  )
}
