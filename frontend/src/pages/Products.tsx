import { Fragment, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { StatusBadge } from '../components/StatusBadge'
import { StoreSelect } from '../components/Layout'
import { initials, num, SEASONS, som, variantLabel, variantState } from '../format'
import { useStore } from '../store'
import { useApi } from '../hooks'
import type { Category, Page, Product } from '../types'

const STATUS_TABS = [
  { value: '', label: 'Hammasi' },
  { value: 'low', label: 'Kam qolgan' },
  { value: 'stale', label: 'Astatka' },
  { value: 'out', label: 'Tugagan' },
  { value: 'ok', label: 'Yetarli' },
]

function VariantPills({ product, threshold }: { product: Product; threshold: number }) {
  return (
    <div className="variant-pills">
      {product.variants.map((v) => {
        const qty = v.stock_total ?? 0
        return (
          <span key={v.id} className={`variant-pill ${variantState(qty, threshold)}`}>
            {variantLabel(v)} · <b>{qty}</b>
          </span>
        )
      })}
    </div>
  )
}

export function ProductsPage() {
  const { user } = useAuth()
  const threshold = user?.shop.low_stock_threshold ?? 2
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const [expanded, setExpanded] = useState<number | null>(null)
  const categories = useApi<Category[]>('/categories/')

  // Qidiruvni yozish to'xtagandan keyin URL'ga yozamiz.
  useEffect(() => {
    const t = setTimeout(() => update({ search }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!('page' in changes)) next.delete('page')
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
  }

  const { selected } = useStore()
  const query = new URLSearchParams(params)
  if (selected) query.set('warehouse', String(selected))
  const { data, loading, error } = useApi<Page<Product>>(`/products/?${query}`)
  const page = Number(params.get('page') ?? 1)
  const pageSize = 20

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tovarlar</h1>
          {data && <p>{num(data.count)} model{params.toString() ? ' (filtr bo\'yicha)' : ''}</p>}
        </div>
        <div className="actions">
          <StoreSelect />
          <Link className="btn btn-primary" to="/tovarlar/yangi">+ Yangi tovar</Link>
        </div>
      </div>

      <div className="card" style={{ padding: 14, marginBottom: 16 }}>
        <div className="filters">
          <input className="input" type="search" aria-label="Tovar qidirish" placeholder="Nom, artikul yoki shtrix-kod bo'yicha qidirish" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input" aria-label="Kategoriya" value={params.get('category') ?? ''} onChange={(e) => update({ category: e.target.value })}>
            <option value="">Barcha kategoriyalar</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select className="input" aria-label="Mavsum" value={params.get('season') ?? ''} onChange={(e) => update({ season: e.target.value })}>
            <option value="">Barcha mavsumlar</option>
            {SEASONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <div className="tabs" role="group" aria-label="Holat bo'yicha filtr">
            {STATUS_TABS.map((t) => (
              <button key={t.value} aria-pressed={(params.get('status') ?? '') === t.value} className={(params.get('status') ?? '') === t.value ? 'active' : ''} onClick={() => update({ status: t.value })}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading && !data && <div className="loading">Yuklanmoqda…</div>}
        {data && data.results.length === 0 && (
          <div className="empty">
            <b>Tovar topilmadi</b>
            {params.toString() ? 'Filtrni o\'zgartirib ko\'ring.' : 'Birinchi tovaringizni qo\'shing.'}
          </div>
        )}
        {data && data.results.length > 0 && (
          <>
            <div className="table-wrap product-table">
              <table>
                <thead>
                  <tr>
                    <th>Tovar</th>
                    <th>Kategoriya</th>
                    <th className="num">Variantlar</th>
                    <th className="num">Qoldiq</th>
                    <th className="num">Sotish narxi</th>
                    <th>Holat</th>
                    <th><span className="sr-only">Variantlar</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((p) => (
                    <Fragment key={p.id}>
                      <tr className="row-click" onClick={() => navigate(`/tovarlar/${p.id}`)}>
                        <td>
                          <div className="product-cell">
                            <div className="thumb">{initials(p.name)}</div>
                            <div>
                              <b>{p.name}</b>
                              <div className="sub">{p.sku || '—'}</div>
                            </div>
                          </div>
                        </td>
                        <td>{p.category_name ?? <span className="sub">—</span>}</td>
                        <td className="num">{p.variant_count}</td>
                        <td className="num">{num(p.total_stock)} dona</td>
                        <td className="num">
                          {som(p.final_price)}
                          {p.discount_percent > 0 && <div><span className="discount-tag">−{p.discount_percent}%</span></div>}
                        </td>
                        <td><StatusBadge status={p.status} /></td>
                        <td className="num">
                          <button
                            className="link-btn"
                            onClick={(e) => {
                              e.stopPropagation()
                              setExpanded(expanded === p.id ? null : p.id)
                            }}
                          >
                            {expanded === p.id ? 'Yopish' : 'Variantlar'}
                          </button>
                        </td>
                      </tr>
                      {expanded === p.id && (
                        <tr className="expand-row">
                          <td colSpan={7}>
                            <VariantPills product={p} threshold={threshold} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="product-cards">
              {data.results.map((p) => (
                <Link key={p.id} to={`/tovarlar/${p.id}`} className="product-card" style={{ color: 'inherit' }}>
                  <div className="thumb">{initials(p.name)}</div>
                  <div className="info">
                    <div className="name">{p.name}</div>
                    <div className="sub">
                      {[p.sku, p.category_name].filter(Boolean).join(' · ') || '—'} · {p.variant_count} variant
                    </div>
                    <div className="meta">
                      <span>
                        <b>{num(p.total_stock)}</b> dona · {som(p.final_price)}
                        {p.discount_percent > 0 && <> <span className="discount-tag">−{p.discount_percent}%</span></>}
                      </span>
                      <StatusBadge status={p.status} />
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            {data.count > pageSize && (
              <div className="pagination">
                <span>
                  {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data.count)} / {data.count}
                </span>
                <div className="actions">
                  <button className="btn btn-sm" disabled={!data.previous} onClick={() => update({ page: String(page - 1) })}>Oldingi</button>
                  <button className="btn btn-sm" disabled={!data.next} onClick={() => update({ page: String(page + 1) })}>Keyingi</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
