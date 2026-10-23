import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RevenueChart, ShareBars } from '../components/Charts'
import { Icon } from '../components/Icon'
import { StoreSelect } from '../components/Layout'
import { initials, num, som } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import type { Report } from '../types'

const iso = (d: Date) => d.toISOString().slice(0, 10)

function preset(kind: 'month' | '7' | '30' | '90') {
  const end = new Date()
  const start = new Date()
  if (kind === 'month') start.setDate(1)
  else start.setDate(end.getDate() - Number(kind) + 1)
  return { from: iso(start), to: iso(end) }
}

const PRESETS: ['7' | 'month' | '30' | '90', string][] = [
  ['7', '7 kun'],
  ['month', 'Shu oy'],
  ['30', '30 kun'],
  ['90', '90 kun'],
]

export function ReportsPage() {
  const { param } = useStore()
  const [range, setRange] = useState(preset('month'))
  const { data, loading, error } = useApi<Report>(`/reports/?from=${range.from}&to=${range.to}&${param}`)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hisobotlar</h1>
          <p>Tushum va foyda alohida hisoblanadi</p>
        </div>
        <div className="actions">
          <StoreSelect />
          <input className="input" type="date" aria-label="Boshlanish sanasi" style={{ width: 'auto' }} value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} />
          <input className="input" type="date" aria-label="Tugash sanasi" style={{ width: 'auto' }} value={range.to} min={range.from} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        </div>
      </div>
      <div className="chip-row" role="group" aria-label="Davr">
        {PRESETS.map(([kind, label]) => {
          const p = preset(kind)
          const active = p.from === range.from && p.to === range.to
          return (
            <button key={kind} className={`chip-btn ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => setRange(p)}>
              {label}
            </button>
          )
        })}
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading && !data && <div className="loading">Yuklanmoqda…</div>}
      {data && (
        <>
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <div className="card stat kpi">
              <span><Icon name="cart" size={16} /> Tushum</span>
              <b>{som(data.totals.revenue)}</b>
              <small>{data.totals.checks} ta chek</small>
            </div>
            <div className="card stat kpi">
              <span><Icon name="wallet" size={16} /> Foyda{data.totals.missing_cost > 0 && ' (taxminiy)'}</span>
              <b>{som(data.totals.profit)}</b>
              <small>{data.totals.missing_cost > 0 ? `${data.totals.missing_cost} ta tovarda tannarx yo'q` : 'tannarx asosida'}</small>
            </div>
            <div className="card stat kpi">
              <span><Icon name="box" size={16} /> Sotilgan</span>
              <b>{num(data.totals.units)} dona</b>
            </div>
            <div className="card stat kpi">
              <span><Icon name="receipt" size={16} /> O'rtacha chek</span>
              <b>{som(data.totals.avg_check)}</b>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <h2>Tushum va foyda</h2>
            <RevenueChart data={data.series} height={220} />
          </div>

          <div className="grid grid-3" style={{ alignItems: 'start' }}>
            <div className="card">
              <h2>Eng ko'p sotilgan</h2>
              <ul className="list mini-list">
                {data.top.map((r) => (
                  <li key={r.product}>
                    <Link to={`/tovarlar/${r.product}`} className="product-cell" style={{ color: 'inherit' }}>
                      <div className="thumb">{initials(r.name)}</div>
                      <div><b>{r.name}</b><div className="sub">{som(r.revenue)}</div></div>
                    </Link>
                    <b>{r.units} dona</b>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card">
              <h2>Eng kam sotilgan</h2>
              <ul className="list mini-list">
                {data.bottom.map((r) => (
                  <li key={r.product}>
                    <Link to={`/tovarlar/${r.product}`} className="product-cell" style={{ color: 'inherit' }}>
                      <div className="thumb">{initials(r.name)}</div>
                      <div><b>{r.name}</b><div className="sub">qoldiq {r.stock} dona</div></div>
                    </Link>
                    <span className="badge badge-low">{r.units} dona</span>
                  </li>
                ))}
              </ul>
              <Link to="/astatka" style={{ fontSize: 14, fontWeight: 600 }}>Astatka xavfi →</Link>
            </div>
            <div className="card">
              <h2>Kategoriyalar bo'yicha tushum</h2>
              <ShareBars rows={data.categories.map((c) => ({ label: c.name, value: c.revenue, display: som(c.revenue) }))} />
              <h2 style={{ marginTop: 18 }}>To'lov turlari</h2>
              <ShareBars rows={data.payments.map((p) => ({ label: p.label, value: p.count, display: `${p.count} chek` }))} />
            </div>
          </div>
        </>
      )}
    </>
  )
}
