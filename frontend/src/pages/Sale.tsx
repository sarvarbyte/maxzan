import { useMemo, useState } from 'react'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { axes, initials, som, variantLabel } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import { NO_CUSTOMER, type Category, type Page, type Payment, type PickedCustomer, type Product, type Sale, type Variant } from '../types'
import { CheckDraw } from '../components/CheckDraw'
import { CustomerPicker } from '../components/CustomerPicker'
import { PrintReceipt } from '../components/Receipt'
import { useAuth } from '../auth'

type Line = { product: Product; variant: Variant; quantity: number; price: number }

const PAYMENTS: { value: Payment; label: string }[] = [
  { value: 'cash', label: 'Naqd' },
  { value: 'card', label: 'Karta' },
  { value: 'online', label: 'Click / Payme' },
  { value: 'credit', label: 'Nasiya' },
]

const qtyIn = (v: Variant, warehouse: number) => v.stocks?.find((s) => s.warehouse === warehouse)?.quantity ?? 0

/** Rang va o'lchamni tanlash oynachasi: faqat shu do'konda bor variantlar faol. */
function VariantPicker({ product, warehouse, inCart, onAdd, onClose }: {
  product: Product
  warehouse: number
  inCart: (v: Variant) => number
  onAdd: (v: Variant) => void
  onClose: () => void
}) {
  const { colors, sizes } = axes(product.variants)
  const [color, setColor] = useState(colors.length === 1 ? colors[0] : null)
  const [size, setSize] = useState(sizes.length === 1 ? sizes[0] : null)
  const find = (c: string | null, s: string | null) => product.variants.find((v) => v.color === c && v.size === s)
  const left = (v?: Variant) => (v ? qtyIn(v, warehouse) - inCart(v) : 0)
  const chosen = find(color, size)

  return (
    <Modal onClose={onClose} labelledBy="picker-h">
        <h3 id="picker-h">{product.name}</h3>
        <span className="sub">{product.sku} · {som(product.final_price)}</span>
        {colors.length > 1 || colors[0] ? (
          <>
            <div className="label">Rangni tanlang</div>
            <div className="chips">
              {colors.map((c) => {
                const any = product.variants.some((v) => v.color === c && left(v) > 0)
                return (
                  <button key={c} aria-pressed={color === c} className={`chip-btn ${color === c ? 'active' : ''}`} disabled={!any} onClick={() => setColor(c)}>
                    {c || '—'}
                  </button>
                )
              })}
            </div>
          </>
        ) : null}
        {sizes.length > 1 || sizes[0] ? (
          <>
            <div className="label">O'lchamni tanlang</div>
            <div className="chips">
              {sizes.map((s) => {
                const v = color !== null ? find(color, s) : undefined
                const n = v ? left(v) : product.variants.filter((x) => x.size === s).reduce((a, x) => a + left(x), 0)
                return (
                  <button key={s} aria-pressed={size === s} aria-label={`${s}, ${n} dona bor`} className={`chip-btn ${size === s ? 'active' : ''}`} disabled={n <= 0} onClick={() => setSize(s)}>
                    {s} <small>{n}</small>
                  </button>
                )
              })}
            </div>
          </>
        ) : null}
        <div className="actions" style={{ marginTop: 18 }}>
          <button className="btn" onClick={onClose} style={{ flex: 1 }}>Bekor</button>
          <button className="btn btn-primary" style={{ flex: 2 }} disabled={!chosen || left(chosen) <= 0} onClick={() => chosen && onAdd(chosen)}>
            Savatga qo'shish
          </button>
        </div>
    </Modal>
  )
}

export function SalePage() {
  const { user } = useAuth()
  const store = useStore()
  const warehouse = store.selected ?? store.warehouses.find((w) => w.is_default)?.id ?? store.warehouses[0]?.id
  const categories = useApi<Category[]>('/categories/')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<number | null>(null)
  const [picking, setPicking] = useState<Product | null>(null)
  const [cart, setCart] = useState<Line[]>([])
  const [discount, setDiscount] = useState(0)
  const [payment, setPayment] = useState<Payment>('cash')
  const [customer, setCustomer] = useState<PickedCustomer>(NO_CUSTOMER)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Sale | null>(null)
  const [showCart, setShowCart] = useState(false)

  const catalog = useApi<Page<Product>>('/products/?page_size=500')
  const products = useMemo(() => catalog.data?.results ?? [], [catalog.data])
  const loading = !catalog.data
  const load = catalog.reload

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (category && p.category !== category) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.variants.some((v) => v.barcode === q)
    })
  }, [products, search, category])

  const inCart = (v: Variant) => cart.filter((l) => l.variant.id === v.id).reduce((s, l) => s + l.quantity, 0)
  const subtotal = cart.reduce((s, l) => s + l.quantity * l.price, 0)
  const total = Math.max(subtotal - discount, 0)
  const units = cart.reduce((s, l) => s + l.quantity, 0)

  function add(product: Product, variant: Variant) {
    setCart((c) => {
      const i = c.findIndex((l) => l.variant.id === variant.id)
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, quantity: l.quantity + 1 } : l))
      return [...c, { product, variant, quantity: 1, price: variant.sale_price ?? product.final_price }]
    })
    setPicking(null)
  }

  function changeQty(i: number, d: number) {
    setCart((c) =>
      c.flatMap((l, j) => {
        if (j !== i) return [l]
        const q = l.quantity + d
        if (q <= 0) return []
        if (warehouse && q > qtyIn(l.variant, warehouse)) return [l]
        return [{ ...l, quantity: q }]
      }),
    )
  }

  function pick(p: Product) {
    if (!warehouse) return
    const avail = p.variants.filter((v) => qtyIn(v, warehouse) - inCart(v) > 0)
    if (p.variants.length === 1 && avail.length === 1) add(p, avail[0])
    else setPicking(p)
  }

  async function pay() {
    if (!warehouse || cart.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const sale = await api<Sale>('/sales/', {
        method: 'POST',
        body: {
          warehouse,
          payment,
          discount,
          // Mavjud mijoz tanlangan bo'lsa id, aks holda backend ism/telefon bo'yicha topadi yoki yaratadi
          ...(customer.id ? { customer: customer.id } : { customer_name: customer.name, customer_phone: customer.phone }),
          items: cart.map((l) => ({ variant: l.variant.id, quantity: l.quantity, unit_price: l.price })),
        },
      })
      setDone(sale)
      setCart([])
      setDiscount(0)
      setCustomer(NO_CUSTOMER)
      setPayment('cash')
      setShowCart(false)
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const whName = store.warehouses.find((w) => w.id === warehouse)?.name

  return (
    <>
      <div className={`pos ${showCart ? 'show-cart' : ''}`}>
        <div className="catalog">
          <div className="page-head" style={{ marginBottom: 12 }}>
            <div>
              <h1>Savdo</h1>
              <p>{whName ? `${whName} · ` : ''}rang va o'lchamni tanlab savatga qo'shing</p>
            </div>
            {store.warehouses.length > 1 && (
              <label className="store-select">
                <Icon name="store" size={18} />
                <select value={warehouse ?? ''} onChange={(e) => { store.setSelected(Number(e.target.value)); setCart([]) }} aria-label="Do'kon">
                  {store.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="pos-search">
            <Icon name="barcode" />
            <input aria-label="Tovar qidirish" placeholder="Tovar nomi, artikul yoki shtrix-kod" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
          </div>
          <div className="chip-row" role="group" aria-label="Kategoriya">
            <button aria-pressed={category === null} className={`chip-btn ${category === null ? 'active' : ''}`} onClick={() => setCategory(null)}>Hammasi</button>
            {categories.data?.map((c) => (
              <button key={c.id} aria-pressed={category === c.id} className={`chip-btn ${category === c.id ? 'active' : ''}`} onClick={() => setCategory(c.id)}>{c.name}</button>
            ))}
          </div>
          {loading && <div className="loading">Yuklanmoqda…</div>}
          <div className="tiles">
            {visible.map((p) => {
              const stock = warehouse ? p.variants.reduce((s, v) => s + qtyIn(v, warehouse) - inCart(v), 0) : 0
              return (
                <button key={p.id} className={`tile ${stock <= 0 ? 'empty-stock' : ''}`} disabled={stock <= 0} onClick={() => pick(p)}>
                  <div className="thumb">{initials(p.name)}</div>
                  {p.discount_percent > 0 && <span className="discount-tag disc">−{p.discount_percent}%</span>}
                  <b>{p.name}</b>
                  <span className="price">
                    {som(p.final_price)}
                    {p.discount_percent > 0 && <span className="old">{som(p.sale_price)}</span>}
                  </span>
                  <span className="sub">{stock > 0 ? `${stock} dona` : 'Bu do\'konda yo\'q'}</span>
                </button>
              )
            })}
          </div>
          {!loading && visible.length === 0 && <div className="empty"><b>Tovar topilmadi</b></div>}
        </div>

        <div className="card cart">
          <div className="card-head">
            <h2 aria-live="polite">Savat · <span key={units} className="bump">{units}</span> ta</h2>
            {showCart && <button className="link-btn" onClick={() => setShowCart(false)}>← Tovarlar</button>}
          </div>
          {cart.length === 0 && <p className="sub">Savat bo'sh. Chapdan tovar tanlang.</p>}
          <div className="cart-items">
            {cart.map((l, i) => (
              <div key={l.variant.id} className="cart-line">
                <div className="info">
                  <b>{l.product.name}</b>
                  <span className="sub">{variantLabel(l.variant)} · {som(l.price)}</span>
                </div>
                <div className="qty-ctl">
                  <button onClick={() => changeQty(i, -1)} aria-label="Kamaytirish"><Icon name="minus" size={16} /></button>
                  <span>{l.quantity}</span>
                  <button onClick={() => changeQty(i, 1)} aria-label="Ko'paytirish"><Icon name="plus" size={16} /></button>
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12 }}>
            <div className="total-row"><span className="sub">Summa</span><span>{som(subtotal)}</span></div>
            <div className="total-row" style={{ alignItems: 'center' }}>
              <span className="sub">Chegirma (so'm)</span>
              <input
                aria-label="Chegirma, so'm"
                className="input"
                style={{ width: 140, height: 36, textAlign: 'right' }}
                inputMode="numeric"
                value={discount ? discount.toLocaleString('ru-RU').replace(/ /g, ' ') : ''}
                placeholder="0"
                onChange={(e) => setDiscount(Math.min(Number(e.target.value.replace(/\D/g, '') || 0), subtotal))}
              />
            </div>
            <div className="total-row"><span>Jami</span><b>{som(total)}</b></div>
          </div>
          <div className="pay-grid" role="group" aria-label="To'lov turi">
            {PAYMENTS.map((p) => (
              <button key={p.value} aria-pressed={payment === p.value} className={payment === p.value ? 'active' : ''} onClick={() => setPayment(p.value)}>{p.label}</button>
            ))}
          </div>
          <CustomerPicker value={customer} onChange={setCustomer} required={payment === 'credit'} />
          {error && <div className="alert alert-error" style={{ marginTop: 10 }}>{error}</div>}
          <button className="btn btn-primary btn-pay" disabled={busy || cart.length === 0 || (payment === 'credit' && !customer.name.trim())} onClick={pay}>
            {busy ? 'Saqlanmoqda…' : `To'lash · ${som(total)}`}
          </button>
        </div>
      </div>

      {cart.length > 0 && !showCart && (
        <button className="btn btn-primary btn-block mobile-cart-bar" style={{ height: 52 }} onClick={() => setShowCart(true)}>
          <Icon name="cart" /> Savat · {units} ta · {som(total)}
        </button>
      )}

      {picking && warehouse && (
        <VariantPicker product={picking} warehouse={warehouse} inCart={inCart} onAdd={(v) => add(picking, v)} onClose={() => setPicking(null)} />
      )}

      {done && (
        <Modal onClose={() => setDone(null)} className="success" labelledBy="done-h">
            <div style={{ display: 'grid', placeItems: 'center', marginBottom: 8 }}><CheckDraw /></div>
            <h3 id="done-h" role="status">Savdo saqlandi · chek #{done.id}</h3>
            <p className="sub">{done.payment_label}{done.customer_name && ` · ${done.customer_name}`}</p>
            <ul className="list" style={{ textAlign: 'left' }}>
              {done.items.map((i) => (
                <li key={i.variant}>
                  <span>{i.variant_label}</span>
                  <span>{i.quantity} × {som(i.unit_price)}</span>
                </li>
              ))}
            </ul>
            {done.discount > 0 && <div className="total-row"><span className="sub">Chegirma</span><span>−{som(done.discount)}</span></div>}
            <div className="total-row"><span>Jami</span><b>{som(done.total)}</b></div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => window.print()}>
                <Icon name="receipt" size={18} /> Chekni chop etish
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setDone(null)} autoFocus>Yangi savdo</button>
            </div>
            <PrintReceipt sale={done} shopName={user?.shop.name ?? 'Maxzan'} seller={user?.full_name || ''} />
        </Modal>
      )}
    </>
  )
}
