import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { UnitsChart } from '../components/Charts'
import { Icon } from '../components/Icon'
import { StatusBadge } from '../components/StatusBadge'
import { StockMatrix } from '../components/StockMatrix'
import { date, initials, num, som, variantLabel } from '../format'
import { useApi } from '../hooks'
import type { Movement, Page, Product, Variant, Warehouse } from '../types'
import { useDialog } from '../components/Dialog'

const KIND_ICON: Record<Movement['kind'], { icon: string; cls: string }> = {
  receipt: { icon: 'arrowDown', cls: 'ico-ok' },
  sale: { icon: 'arrowUp', cls: 'ico-stale' },
  adjust: { icon: 'info', cls: 'ico-low' },
  transfer: { icon: 'transfer', cls: 'badge-blue' },
}

export function ProductDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const threshold = user?.shop.low_stock_threshold ?? 2
  const { data: p, error, reload } = useApi<Product>(`/products/${id}/`)
  const warehouses = useApi<Warehouse[]>('/warehouses/')
  const movements = useApi<Page<Movement>>(`/movements/?product=${id}`)
  const sales = useApi<{ units: number; series: { date: string; units: number }[] }>(`/products/${id}/sales/?days=30`)
  const [warehouse, setWarehouse] = useState<number | undefined>()
  const [msg, setMsg] = useState<string | null>(null)
  const dialog = useDialog()

  if (error) return <div className="alert alert-error">{error}</div>
  if (!p) return <div className="loading">Yuklanmoqda…</div>

  const markup = p.cost_price ? Math.round(((p.sale_price - p.cost_price) / p.cost_price) * 100) : null
  const byWarehouse = (warehouses.data ?? []).map((w) => ({
    ...w,
    qty: p.variants.reduce((sum, v) => sum + (v.stocks?.find((s) => s.warehouse === w.id)?.quantity ?? 0), 0),
  }))

  async function archive() {
    const ok = await dialog.confirm({
      title: `"${p!.name}" o'chirilsinmi?`,
      text: "Kirim yoki savdo tarixi bo'lsa, tovar o'chirilmaydi, arxivga o'tadi.",
      ok: "O'chirish",
      danger: true,
    })
    if (!ok) return
    await api(`/products/${p!.id}/`, { method: 'DELETE' })
    navigate('/tovarlar')
  }

  async function setDiscount() {
    const raw = await dialog.prompt({
      title: `${p!.name}: chegirma`,
      label: 'Chegirma foizi',
      value: String(p!.discount_percent || 20),
      hint: "0 yozsangiz chegirma olib tashlanadi. Ko'pi bilan 90%.",
      numeric: true,
      suffix: '%',
      ok: 'Qo\'llash',
    })
    if (raw === null) return
    const value = Math.min(Math.max(Number(raw.replace(/\D/g, '') || 0), 0), 90)
    await api('/stale/discount/', { method: 'POST', body: { product: p!.id, discount: value } })
    setMsg(value ? `${value}% chegirma qo'yildi.` : 'Chegirma olib tashlandi.')
    reload()
  }

  async function correct(v: Variant, qty: number) {
    if (!warehouse) return
    const name = byWarehouse.find((w) => w.id === warehouse)?.name
    const raw = await dialog.prompt({
      title: `Qoldiqni to'g'rilash: ${variantLabel(v)}`,
      label: `${name}dagi sanalgan haqiqiy soni`,
      value: String(qty),
      hint: `Hozir tizimda ${qty} dona. Farq "Tuzatish" sifatida tarixga yoziladi.`,
      numeric: true,
      suffix: 'dona',
    })
    if (raw === null || raw.trim() === '') return
    try {
      await api('/stock/adjust/', { method: 'POST', body: { variant: v.id, warehouse, quantity: Number(raw.replace(/\D/g, '') || 0), note: 'Sanash' } })
      setMsg('Qoldiq to\'g\'rilandi va tarixga yozildi.')
      reload()
      movements.reload()
    } catch (e) {
      setMsg((e as Error).message)
    }
  }

  return (
    <>
      <div className="crumbs">
        <Link to="/tovarlar">Tovarlar</Link> / {p.name}
      </div>
      <div className="page-head">
        <div>
          <h1>{p.name}</h1>
          <p>
            {[p.sku, p.brand, p.category_name, `Mavsum: ${p.season_label}`].filter(Boolean).join(' · ')}
            {!p.is_active && ' · Arxivda'}
          </p>
        </div>
        <div className="actions">
          <Link className="btn" to={`/tovarlar/${p.id}/tahrirlash`}>Tahrirlash</Link>
          <Link className="btn" to={`/ombor?product=${p.id}`}>Ko'chirish</Link>
          <button className="btn" onClick={setDiscount}>Chegirma</button>
          <Link className="btn btn-primary" to={`/kirim/yangi?product=${p.id}`}>Kirim qilish</Link>
        </div>
      </div>
      {msg && <div className="alert alert-info">{msg}</div>}

      <div className="grid grid-side" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="product-cell" style={{ marginBottom: 16 }}>
            <div className="thumb" style={{ width: 64, height: 64, fontSize: 22 }}>{initials(p.name)}</div>
            <div>
              <StatusBadge status={p.status} />
              {p.discount_percent > 0 && <div style={{ marginTop: 6 }}><span className="discount-tag">−{p.discount_percent}% chegirma</span></div>}
            </div>
          </div>
          <dl className="kv">
            <dt>Tannarx</dt>
            <dd>{p.cost_price ? som(p.cost_price) : <span className="qty-warn">kiritilmagan</span>}</dd>
            <dt>Sotish narxi</dt>
            <dd>{som(p.sale_price)}</dd>
            {p.discount_percent > 0 && (
              <>
                <dt>Chegirmali narx</dt>
                <dd style={{ color: 'var(--danger)' }}>{som(p.final_price)}</dd>
              </>
            )}
            <dt>Ustama</dt>
            <dd>{markup === null ? '—' : `${markup}%`}</dd>
            <dt>Jami qoldiq</dt>
            <dd>{num(p.total_stock)} dona</dd>
          </dl>
          {p.description && <p className="sub" style={{ marginTop: 14 }}>{p.description}</p>}
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Variantlar (rang × o'lcham)</h2>
            {byWarehouse.length > 1 && (
              <select className="input" aria-label="Ombor" style={{ width: 'auto', height: 36 }} value={warehouse ?? ''} onChange={(e) => setWarehouse(e.target.value ? Number(e.target.value) : undefined)}>
                <option value="">Barcha omborlar</option>
                {byWarehouse.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            )}
          </div>
          <StockMatrix variants={p.variants} threshold={threshold} warehouse={warehouse} onCell={warehouse ? correct : undefined} />
          <p className="sub" style={{ marginTop: 12, marginBottom: 0 }}>
            Jami: <b>{num(warehouse ? byWarehouse.find((w) => w.id === warehouse)?.qty ?? 0 : p.total_stock)} dona</b> · sariq: {threshold} va undan kam, kulrang: tugagan.
            {warehouse ? ' Sanashdan keyin to\'g\'rilash uchun katakni bosing.' : ' Qoldiqni to\'g\'rilash uchun omborni tanlang.'}
          </p>
        </div>
      </div>

      <div className="grid grid-3" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Do'konlar bo'yicha</h2>
          <ul className="list">
            {byWarehouse.map((w) => (
              <li key={w.id}>
                <span>{w.name}</span>
                <b>{num(w.qty)} dona</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <div className="card-head">
            <h2>So'nggi 30 kun sotuv</h2>
            <b>{sales.data?.units ?? 0} dona</b>
          </div>
          {sales.data && <UnitsChart data={sales.data.series} />}
          {sales.data && sales.data.units === 0 && <p className="sub">30 kunda sotilmagan.</p>}
        </div>
        <div className="card">
          <h2>Harakatlar tarixi</h2>
          {movements.data?.results.length === 0 && <p className="sub">Hali harakat yo'q. Birinchi kirimni qiling.</p>}
          <ul className="list mini-list">
            {movements.data?.results.slice(0, 10).map((m) => (
              <li key={m.id}>
                <div className="product-cell">
                  <span className={`ico badge ${KIND_ICON[m.kind].cls}`} style={{ width: 30, height: 30, padding: 0, justifyContent: 'center' }}>
                    <Icon name={KIND_ICON[m.kind].icon} size={15} />
                  </span>
                  <div>
                    <b>{m.kind_label}</b> · {m.variant_label.replace(`${p.name} · `, '')}
                    <div className="sub">{m.warehouse_name} · {date(m.created_at)}</div>
                  </div>
                </div>
                <span className={m.quantity > 0 ? 'qty-in' : 'qty-out'}>
                  {m.quantity > 0 ? '+' : ''}{m.quantity}
                </span>
              </li>
            ))}
          </ul>
          <button className="link-btn" style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }} onClick={archive}>Tovarni o'chirish / arxivlash</button>
        </div>
      </div>
    </>
  )
}
