import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiBlob } from '../api'
import { ChangeChip, RevenueChart, ShareBars } from '../components/Charts'
import { Icon } from '../components/Icon'
import { StoreSelect } from '../components/Layout'
import { initials, num, som } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import type { Report } from '../types'
import { useToast } from '../components/Toast'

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
  const toast = useToast()
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null)

  /** Hisobotni fayl qilib yuklab olish: PDF (o'qish, chop etish) yoki Excel (o'zi hisoblash uchun). */
  async function download(kind: 'pdf' | 'xlsx') {
    setBusy(kind)
    try {
      const blob = await apiBlob(`/reports/${kind}/?from=${range.from}&to=${range.to}&${param}`)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `maxzan-hisobot-${range.from}_${range.to}.${kind}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      toast(kind === 'pdf' ? 'PDF hisobot yuklab olindi' : 'Excel hisobot yuklab olindi')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hisobotlar</h1>
          <p>Tushum va foyda alohida hisoblanadi</p>
        </div>
        <div className="actions">
          <StoreSelect />
          <button className="btn" onClick={() => download('xlsx')} disabled={busy !== null}>
            <Icon name="download" size={18} /> {busy === 'xlsx' ? 'Tayyorlanmoqda…' : 'Excel'}
          </button>
          <button className="btn btn-primary" onClick={() => download('pdf')} disabled={busy !== null}>
            <Icon name="download" size={18} /> {busy === 'pdf' ? 'Tayyorlanmoqda…' : 'PDF yuklab olish'}
          </button>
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
              <span className="change-row"><ChangeChip label="" partial={data.compare.partial} value={data.compare.change.revenue} /><small>{data.totals.checks} ta chek</small></span>
            </div>
            <div className="card stat kpi">
              <span><Icon name="wallet" size={16} /> Foyda{data.totals.missing_cost > 0 && ' (taxminiy)'}</span>
              <b>{som(data.totals.profit)}</b>
              <ChangeChip label="" partial={data.compare.partial} value={data.compare.change.profit} />
              <small>{data.totals.missing_cost > 0 ? `${data.totals.missing_cost} ta tovarda tannarx yo'q` : 'tannarx asosida'}</small>
            </div>
            <div className="card stat kpi">
              <span><Icon name="box" size={16} /> Sotilgan</span>
              <b>{num(data.totals.units)} dona</b>
              <ChangeChip label="" partial={data.compare.partial} value={data.compare.change.units} />
            </div>
            <div className="card stat kpi">
              <span><Icon name="receipt" size={16} /> O'rtacha chek</span>
              <b>{som(data.totals.avg_check)}</b>
              <ChangeChip label="" partial={data.compare.partial} value={data.compare.change.avg_check} />
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-head" style={{ flexWrap: 'wrap' }}>
              <h2>Tushum va foyda</h2>
              <span className="sub">
                Solishtirish: {data.compare.previous_from.split('-').reverse().join('.')} – {data.compare.previous_to.split('-').reverse().join('.')} ({som(data.compare.previous.revenue)})
              </span>
            </div>
            {data.compare.partial && (
              <p className="alert alert-info" style={{ margin: '0 0 12px' }}>
                Solishtirish to'liq emas: oldingi davrning bir qismida hali savdo bo'lmagan, shuning uchun foizlar haqiqiydan katta chiqadi.
                Aniq natija uchun qisqaroq davrni tanlang.
              </p>
            )}
            <RevenueChart data={data.series} height={220} trend={data.trend} />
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
