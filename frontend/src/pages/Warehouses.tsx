import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { axes, date, num, som } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import type { Dashboard, Page, Product, StaleResponse, Transfer } from '../types'
import { useToast } from '../components/Toast'

function ProductSearch({ onPick }: { onPick: (p: Product) => void }) {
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
      <input className="input" type="search" aria-label="Ko'chiriladigan tovarni qidirish" placeholder="Qaysi tovarni ko'chirasiz? Nom yoki artikul" value={q} onChange={(e) => setQ(e.target.value)} />
      {q.trim() && results.length > 0 && (
        <ul className="list card" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: 48, padding: '4px 14px' }}>
          {results.map((p) => (
            <li key={p.id} style={{ cursor: 'pointer' }} onClick={() => { onPick(p); setQ('') }}>
              <span><b>{p.name}</b> <span className="sub">{p.sku}</span></span>
              <span className="sub">{p.total_stock} dona</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TransferForm({ initialProduct, onDone, onClose }: { initialProduct: number | null; onDone: () => void; onClose: () => void }) {
  const { warehouses } = useStore()
  const [source, setSource] = useState(warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id)
  const [target, setTarget] = useState(warehouses.find((w) => !w.is_default)?.id ?? warehouses[1]?.id)
  const [product, setProduct] = useState<Product | null>(null)
  const [qty, setQty] = useState<Record<number, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (initialProduct) api<Product>(`/products/${initialProduct}/`).then(setProduct)
  }, [initialProduct])

  const available = (vid: number) => product?.variants.find((v) => v.id === vid)?.stocks?.find((s) => s.warehouse === source)?.quantity ?? 0
  const items = Object.entries(qty).map(([v, n]) => ({ variant: Number(v), quantity: Number(n || 0) })).filter((i) => i.quantity > 0)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/transfers/', { method: 'POST', body: { source, target, items, note: '' } })
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const { colors, sizes } = product ? axes(product.variants) : { colors: [], sizes: [] }

  return (
    <Modal onClose={onClose} labelledBy="tr-h" className="wide">
      <form onSubmit={submit}>
        <h3 id="tr-h">Ko'chirish</h3>
        <p className="sub">Tovarni bir ombordan boshqasiga o'tkazish</p>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="grid grid-2" style={{ gap: 10, marginTop: 12 }}>
          <div className="field">
            <label htmlFor="tr-src">Qayerdan</label>
            <select id="tr-src" className="input" value={source} onChange={(e) => { setSource(Number(e.target.value)); setQty({}) }}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tr-dst">Qayerga</label>
            <select id="tr-dst" className="input" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
              {warehouses.map((w) => <option key={w.id} value={w.id} disabled={w.id === source}>{w.name}</option>)}
            </select>
          </div>
        </div>
        {!product && <ProductSearch onPick={setProduct} />}
        {product && (
          <>
            <div className="card-head" style={{ marginTop: 4 }}>
              <b>{product.name} <span className="sub">{product.sku}</span></b>
              <button type="button" className="link-btn" onClick={() => { setProduct(null); setQty({}) }}>Boshqa tovar</button>
            </div>
            <div className="matrix-wrap">
              <table className="matrix">
                <thead>
                  <tr><th />{sizes.map((s) => <th key={s}>{s || '—'}</th>)}</tr>
                </thead>
                <tbody>
                  {colors.map((c) => (
                    <tr key={c}>
                      <th className="row-head">{c || '—'}</th>
                      {sizes.map((s) => {
                        const v = product.variants.find((x) => x.color === c && x.size === s)
                        if (!v) return <td key={s}><div className="cell none">×</div></td>
                        const max = available(v.id!)
                        return (
                          <td key={s}>
                            <input
                              className="input"
                              inputMode="numeric"
                              placeholder={max ? `≤${max}` : '0'}
                              disabled={!max}
                              value={qty[v.id!] ?? ''}
                              onChange={(e) => {
                                const n = Math.min(Number(e.target.value.replace(/\D/g, '') || 0), max)
                                setQty({ ...qty, [v.id!]: n ? String(n) : '' })
                              }}
                              aria-label={`${c} ${s}`}
                            />
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="sub">Katakdagi kulrang son: tanlangan ombordagi qoldiq.</p>
          </>
        )}
        <div className="actions" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Bekor</button>
          <button className="btn btn-primary" disabled={busy || !items.length || source === target}>
            {busy ? 'Saqlanmoqda…' : `Ko'chirish · ${items.reduce((s, i) => s + i.quantity, 0)} dona`}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function WarehousesPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const store = useStore()
  const dash = useApi<Dashboard>('/dashboard/?days=7')
  const transfers = useApi<Page<Transfer>>('/transfers/')
  const stale = useApi<StaleResponse>('/stale/')
  const [open, setOpen] = useState(Boolean(params.get('product')))
  const suggestions = stale.data?.items.filter((i) => i.action === 'transfer').slice(0, 5) ?? []
  const maxUnits = Math.max(1, ...(dash.data?.warehouses.map((w) => w.units) ?? [1]))

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ombor</h1>
          <p>Do'konlar bo'yicha qoldiq va ko'chirishlar</p>
        </div>
        <div className="actions">
          <Link className="btn" to="/sozlamalar">+ Do'kon qo'shish</Link>
          <button className="btn btn-primary" onClick={() => setOpen(true)} disabled={store.warehouses.length < 2}>
            <Icon name="transfer" size={18} /> Ko'chirish
          </button>
        </div>
      </div>

      <div className="store-cards">
        {dash.data?.warehouses.map((w) => (
          <div key={w.id} className="card store-card">
            <h3><Icon name="store" size={18} /> {w.name} {w.is_default && <span className="badge badge-ok">asosiy</span>}</h3>
            <div className="big">{num(w.units)} dona</div>
            <div className="sub">{som(w.value)} (tannarx)</div>
            <div className="meter"><div style={{ width: `${(w.units / maxUnits) * 100}%` }} /></div>
            <div className="card-head" style={{ margin: '10px 0 0' }}>
              <span className={w.low ? 'qty-warn' : 'sub'} style={{ fontSize: 13 }}>{w.low} ta variant kam qolgan</span>
              <button className="link-btn" onClick={() => store.setSelected(w.id)}>
                {store.selected === w.id ? 'Tanlangan' : 'Tanlash'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-head">
            <h2>Ko'chirish tavsiyalari</h2>
            <Link to="/astatka">Astatka →</Link>
          </div>
          {suggestions.length === 0 && <p className="sub">Hozircha ko'chirish tavsiyasi yo'q.</p>}
          <ul className="list">
            {suggestions.map((s) => (
              <li key={s.product}>
                <span>
                  <b>{s.name}</b>
                  <div className="sub">{s.days} kun sotilmadi · {s.quantity} dona · {som(s.value)}</div>
                </span>
                <button className="btn btn-sm" onClick={() => { setParams({ product: String(s.product) }); setOpen(true) }}>Ko'chirish</button>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h2>So'nggi ko'chirishlar</h2>
          {transfers.data?.results.length === 0 && <p className="sub">Hali ko'chirish bo'lmagan.</p>}
          <ul className="list">
            {transfers.data?.results.slice(0, 8).map((t) => (
              <li key={t.id}>
                <span>
                  <b>{t.source_name} → {t.target_name}</b>
                  <div className="sub">{date(t.created_at)}{t.note && ` · ${t.note}`}</div>
                </span>
                <span className="badge badge-blue" style={{ whiteSpace: 'nowrap' }}><Icon name="transfer" size={13} /> {t.total_quantity} dona</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card">
        <h2>Inventarizatsiya</h2>
        <p className="sub" style={{ margin: 0 }}>
          Sanashdan keyin variant qoldig'ini tovar kartochkasidagi matritsadan to'g'rilash mumkin. To'liq sanash oynasi keyingi bosqichda.
        </p>
      </div>

      {open && (
        <TransferForm
          initialProduct={Number(params.get('product')) || null}
          onClose={() => { setOpen(false); setParams({}) }}
          onDone={() => { setOpen(false); setParams({}); transfers.reload(); dash.reload(); stale.reload(); toast("Ko'chirish saqlandi") }}
        />
      )}
    </>
  )
}
