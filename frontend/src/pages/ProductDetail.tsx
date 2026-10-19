import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { StatusBadge } from '../components/StatusBadge'
import { StockMatrix } from '../components/StockMatrix'
import { date, initials, num, som } from '../format'
import { useApi } from '../hooks'
import type { Movement, Page, Product, Warehouse } from '../types'

export function ProductDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const threshold = user?.shop.low_stock_threshold ?? 2
  const { data: p, error } = useApi<Product>(`/products/${id}/`)
  const warehouses = useApi<Warehouse[]>('/warehouses/')
  const movements = useApi<Page<Movement>>(`/movements/?product=${id}`)
  const [warehouse, setWarehouse] = useState<number | undefined>()

  if (error) return <div className="alert alert-error">{error}</div>
  if (!p) return <div className="loading">Yuklanmoqda…</div>

  const markup = p.cost_price ? Math.round(((p.sale_price - p.cost_price) / p.cost_price) * 100) : null
  const byWarehouse = (warehouses.data ?? []).map((w) => ({
    ...w,
    qty: p.variants.reduce((sum, v) => sum + (v.stocks?.find((s) => s.warehouse === w.id)?.quantity ?? 0), 0),
  }))

  async function archive() {
    if (!confirm(`"${p!.name}" o'chirilsinmi? Harakatlari bo'lsa arxivga o'tadi.`)) return
    await api(`/products/${p!.id}/`, { method: 'DELETE' })
    navigate('/tovarlar')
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
            {[p.sku, p.category_name, `Mavsum: ${p.season_label}`].filter(Boolean).join(' · ')}
            {!p.is_active && ' · Arxivda'}
          </p>
        </div>
        <div className="actions">
          <button className="btn btn-danger" onClick={archive}>O'chirish</button>
          <Link className="btn" to={`/tovarlar/${p.id}/tahrirlash`}>Tahrirlash</Link>
          <Link className="btn btn-primary" to={`/kirim/yangi?product=${p.id}`}>Kirim qilish</Link>
        </div>
      </div>

      <div className="grid grid-side">
        <div>
          <div className="card">
            <div className="product-cell" style={{ marginBottom: 16 }}>
              <div className="thumb" style={{ width: 56, height: 56, fontSize: 20 }}>{initials(p.name)}</div>
              <StatusBadge status={p.status} />
            </div>
            <dl className="kv">
              <dt>Tannarx</dt>
              <dd>{som(p.cost_price)}</dd>
              <dt>Sotish narxi</dt>
              <dd>{som(p.sale_price)}</dd>
              <dt>Ustama</dt>
              <dd>{markup === null ? '—' : `${markup}%`}</dd>
              <dt>Jami qoldiq</dt>
              <dd>{num(p.total_stock)} dona</dd>
            </dl>
            {p.description && <p className="sub" style={{ marginTop: 14 }}>{p.description}</p>}
          </div>
          <div className="card">
            <h2>Omborlar bo'yicha</h2>
            <ul className="list">
              {byWarehouse.map((w) => (
                <li key={w.id}>
                  <span>{w.name}</span>
                  <b>{num(w.qty)} dona</b>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div>
          <div className="card">
            <div className="page-head" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Variantlar (rang × o'lcham)</h2>
              {byWarehouse.length > 1 && (
                <select className="input" style={{ width: 'auto', height: 36 }} value={warehouse ?? ''} onChange={(e) => setWarehouse(e.target.value ? Number(e.target.value) : undefined)}>
                  <option value="">Barcha omborlar</option>
                  {byWarehouse.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              )}
            </div>
            <StockMatrix variants={p.variants} threshold={threshold} warehouse={warehouse} />
            <p className="sub" style={{ marginTop: 12 }}>
              Sariq: {threshold} va undan kam qolgan. Kulrang: tugagan.
            </p>
          </div>

          <div className="card">
            <h2>Harakatlar tarixi</h2>
            {movements.data?.results.length === 0 && <p className="sub">Hali harakat yo'q. Birinchi kirimni qiling.</p>}
            <ul className="list">
              {movements.data?.results.map((m) => (
                <li key={m.id}>
                  <div>
                    <b>{m.kind_label}</b> · {m.variant_label.replace(`${p.name} · `, '')}
                    <div className="sub">
                      {m.warehouse_name} · {date(m.created_at)}
                    </div>
                  </div>
                  <span className={m.quantity > 0 ? 'qty-in' : 'qty-out'}>
                    {m.quantity > 0 ? '+' : ''}
                    {m.quantity}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  )
}
