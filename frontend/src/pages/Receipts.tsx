import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { axes, date, num, som } from '../format'
import { useApi } from '../hooks'
import type { Page, Product, Receipt, Warehouse } from '../types'
import { useToast } from '../components/Toast'

export function ReceiptsPage() {
  const { data, loading, error } = useApi<Page<Receipt>>('/receipts/')
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kirim</h1>
          <p>Kelgan tovarlar (nakladnoylar)</p>
        </div>
        <div className="actions">
          <Link className="btn btn-primary" to="/kirim/yangi">+ Yangi kirim</Link>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card">
        {loading && !data && <div className="loading">Yuklanmoqda…</div>}
        {data?.results.length === 0 && (
          <div className="empty">
            <b>Hali kirim yo'q</b>
            Kelgan tovarni shu yerda kiriting, qoldiq avtomatik oshadi.
          </div>
        )}
        <ul className="list">
          {data?.results.map((r) => (
            <li key={r.id}>
              <div>
                <b>#{r.id} · {r.supplier || 'Yetkazib beruvchi ko\'rsatilmagan'}</b>
                <div className="sub">
                  {r.warehouse_name} · {date(r.created_at)}
                  {r.note && ` · ${r.note}`}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <b>{num(r.total_quantity)} dona</b>
                <div className="sub">{som(r.total_cost)}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

type Line = { product: Product; qty: Record<number, string>; unit_cost: number }

function ProductPicker({ onPick }: { onPick: (p: Product) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Product[]>([])
  useEffect(() => {
    if (!q.trim()) return
    const t = setTimeout(() => {
      api<Page<Product>>(`/products/?search=${encodeURIComponent(q)}`).then((r) => setResults(r.results.slice(0, 8)))
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  return (
    <div style={{ position: 'relative' }}>
      <input className="input" type="search" placeholder="Tovar nomi, artikul yoki shtrix-kod" value={q} onChange={(e) => setQ(e.target.value)} />
      {q.trim() && results.length > 0 && (
        <ul className="list card" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: 48, padding: '4px 14px' }}>
          {results.map((p) => (
            <li key={p.id} style={{ cursor: 'pointer' }} onClick={() => { onPick(p); setQ('') }}>
              <span>
                <b>{p.name}</b> <span className="sub">{p.sku}</span>
              </span>
              <span className="sub">{p.variant_count} variant</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ReceiptFormPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const warehouses = useApi<Warehouse[]>('/warehouses/')
  const [chosenWarehouse, setWarehouse] = useState<number | null>(null)
  const [supplier, setSupplier] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Tanlanmagan bo'lsa asosiy ombor ishlatiladi (holatga yozmasdan, renderda hisoblanadi).
  const warehouse = chosenWarehouse ?? warehouses.data?.find((w) => w.is_default)?.id ?? warehouses.data?.[0]?.id ?? null

  const addProduct = (p: Product) =>
    setLines((ls) => (ls.some((l) => l.product.id === p.id) ? ls : [...ls, { product: p, qty: {}, unit_cost: p.cost_price }]))

  useEffect(() => {
    const pid = params.get('product')
    if (pid) api<Product>(`/products/${pid}/`).then(addProduct, () => {})
  }, [params])

  const items = lines.flatMap((l) =>
    l.product.variants
      .map((v) => ({ variant: v.id!, quantity: Number(l.qty[v.id!] || 0), unit_cost: l.unit_cost }))
      .filter((i) => i.quantity > 0),
  )
  const totalQty = items.reduce((s, i) => s + i.quantity, 0)
  const totalCost = items.reduce((s, i) => s + i.quantity * i.unit_cost, 0)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!items.length) {
      setError('Kamida bitta variantga son kiriting.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api('/receipts/', { method: 'POST', body: { warehouse, supplier, note, items } })
      toast(`Kirim saqlandi: ${num(totalQty)} dona`)
      navigate(lines.length === 1 ? `/tovarlar/${lines[0].product.id}` : '/kirim')
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="crumbs">
        <Link to="/kirim">Kirim</Link> / Yangi kirim
      </div>
      <div className="page-head">
        <h1>Yangi kirim</h1>
        <div className="actions">
          <Link className="btn" to="/kirim">Bekor qilish</Link>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Kirimni saqlash'}</button>
        </div>
      </div>
      <div className="stepper">
        <span title="Nakladnoy rasmidan avtomatik to'ldirish keyingi bosqichda"><Icon name="camera" size={14} /> 1. Nakladnoy rasmi · tez orada</span>
        <span className="on">2. Tovarlar va sonlar</span>
        <span className={items.length ? 'on' : ''}>3. Saqlash</span>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid grid-side">
        <div className="card">
          <div className="field">
            <label htmlFor="rec-ombor">Ombor</label>
            <select id="rec-ombor" className="input" value={warehouse ?? ''} onChange={(e) => setWarehouse(Number(e.target.value))}>
              {warehouses.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rec-yetkazib-beruvchi">Yetkazib beruvchi</label>
            <input id="rec-yetkazib-beruvchi" className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Masalan, Ali Tekstil" />
          </div>
          <div className="field">
            <label htmlFor="rec-izoh">Izoh</label>
            <input id="rec-izoh" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nakladnoy raqami va h.k." />
          </div>
          <dl className="kv" style={{ marginTop: 8 }}>
            <dt>Jami</dt>
            <dd>{num(totalQty)} dona</dd>
            <dt>Summa</dt>
            <dd>{som(totalCost)}</dd>
          </dl>
        </div>

        <div>
          <div className="card">
            <h2>Tovar qo'shish</h2>
            <ProductPicker onPick={addProduct} />
          </div>
          {lines.map((l, idx) => {
            const { colors, sizes } = axes(l.product.variants)
            const find = (c: string, s: string) => l.product.variants.find((v) => v.color === c && v.size === s)
            const setLine = (patch: Partial<Line>) => setLines((ls) => ls.map((x, i) => (i === idx ? { ...x, ...patch } : x)))
            return (
              <div className="card" key={l.product.id}>
                <div className="page-head" style={{ marginBottom: 10 }}>
                  <div>
                    <h2 style={{ margin: 0 }}>{l.product.name}</h2>
                    <span className="sub">{l.product.sku}</span>
                  </div>
                  <button type="button" className="icon-btn" aria-label="Olib tashlash" onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))}>×</button>
                </div>
                <div className="matrix-wrap">
                  <table className="matrix">
                    <thead>
                      <tr>
                        <th />
                        {sizes.map((s) => <th key={s}>{s || '—'}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {colors.map((c) => (
                        <tr key={c}>
                          <th className="row-head">{c || '—'}</th>
                          {sizes.map((s) => {
                            const v = find(c, s)
                            return (
                              <td key={s}>
                                {v ? (
                                  <input className="input" inputMode="numeric" placeholder="0" value={l.qty[v.id!] ?? ''} onChange={(e) => setLine({ qty: { ...l.qty, [v.id!]: e.target.value.replace(/\D/g, '') } })} aria-label={`${c} ${s} soni`} />
                                ) : (
                                  <div className="cell none">×</div>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="field" style={{ marginTop: 12, marginBottom: 0, maxWidth: 220 }}>
                  <label htmlFor="rec-tannarx-bir-dona-so-m">Tannarx (bir dona, so'm)</label>
                  <input id="rec-tannarx-bir-dona-so-m" className="input" inputMode="numeric" value={l.unit_cost ? num(l.unit_cost) : ''} onChange={(e) => setLine({ unit_cost: Number(e.target.value.replace(/\D/g, '') || 0) })} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </form>
  )
}
