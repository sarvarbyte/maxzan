import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { ChipsInput } from '../components/ChipsInput'
import { Icon } from '../components/Icon'
import { axes, num, SEASONS, som } from '../format'
import { useApi } from '../hooks'
import type { Category, Product, Variant, Warehouse } from '../types'
import { useToast } from '../components/Toast'
import { useDialog } from '../components/Dialog'

const COLOR_SUGGESTIONS = ['Oq', 'Qora', "Ko'k", 'Kulrang', 'Qizil', 'Jigarrang', 'Bej', 'Yashil']
const SIZE_PRESETS: { label: string; sizes: string[] }[] = [
  { label: 'Kiyim', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  { label: 'Oyoq kiyim', sizes: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'] },
  { label: 'Shim', sizes: ['28', '30', '32', '34', '36'] },
]

const key = (c: string, s: string) => `${c}|${s}`
const digits = (v: string) => Number(v.replace(/\D/g, '') || 0)

export function ProductFormPage() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const toast = useToast()
  const dialog = useDialog()
  const categories = useApi<Category[]>('/categories/')
  const warehouses = useApi<Warehouse[]>('/warehouses/')

  const [form, setForm] = useState({ name: '', sku: '', brand: '', category: '' as string, season: 'all', cost_price: 0, sale_price: 0, description: '' })
  const [colors, setColors] = useState<string[]>([])
  const [sizes, setSizes] = useState<string[]>([])
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [existing, setExisting] = useState<Variant[]>([])
  const [qty, setQty] = useState<Record<string, string>>({})
  const [chosenWarehouse, setWarehouse] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!id) return
    api<Product>(`/products/${id}/`).then((p) => {
      setForm({
        name: p.name, sku: p.sku, brand: p.brand, category: p.category ? String(p.category) : '', season: p.season,
        cost_price: p.cost_price, sale_price: p.sale_price, description: p.description,
      })
      const a = axes(p.variants)
      const cs = a.colors.filter(Boolean)
      const ss = a.sizes.filter(Boolean)
      setColors(cs)
      setSizes(ss)
      setExisting(p.variants)
      const have = new Set(p.variants.map((v) => key(v.color, v.size)))
      const ex = new Set<string>()
      for (const c of cs.length ? cs : ['']) for (const s of ss.length ? ss : ['']) if (!have.has(key(c, s))) ex.add(key(c, s))
      setExcluded(ex)
    }, (e) => setError(e.message))
  }, [id])

  // Tanlanmagan bo'lsa asosiy ombor ishlatiladi (holatga yozmasdan, renderda hisoblanadi).
  const warehouse = chosenWarehouse ?? warehouses.data?.find((w) => w.is_default)?.id ?? warehouses.data?.[0]?.id ?? null

  const rows = colors.length ? colors : ['']
  const cols = sizes.length ? sizes : ['']
  const combos = rows.flatMap((c) => cols.map((s) => ({ color: c, size: s }))).filter((v) => !excluded.has(key(v.color, v.size)))
  const totalQty = combos.reduce((sum, v) => sum + Number(qty[key(v.color, v.size)] || 0), 0)
  const markup = form.cost_price ? Math.round(((form.sale_price - form.cost_price) / form.cost_price) * 100) : null

  function toggle(c: string, s: string) {
    setExcluded((prev) => {
      const next = new Set(prev)
      if (next.has(key(c, s))) next.delete(key(c, s))
      else next.add(key(c, s))
      return next
    })
  }

  const [suggesting, setSuggesting] = useState(false)
  const [hint, setHint] = useState<string | null>(null)

  /** Nomidan kategoriya, mavsum, ranglar va o'lcham to'plamini taklif qiladi (AI yoki qoida). */
  async function smartFill() {
    if (!form.name.trim()) return
    setSuggesting(true)
    try {
      const s = await api<{ category: string | null; season: string; sizes: string | null; colors: string[]; note: string; source: string }>(
        '/advice/product-suggest/',
        { method: 'POST', body: { name: form.name } },
      )
      const cat = categories.data?.find((c) => c.name === s.category)
      setForm((f) => ({ ...f, category: cat ? String(cat.id) : f.category, season: s.season || f.season }))
      if (s.colors.length) setColors((cur) => (cur.length ? cur : s.colors))
      const preset = { clothes: SIZE_PRESETS[0], shoes: SIZE_PRESETS[1], pants: SIZE_PRESETS[2] }[s.sizes ?? ''] as (typeof SIZE_PRESETS)[number] | undefined
      if (preset) setSizes((cur) => (cur.length ? cur : preset.sizes))
      setHint(s.note || (s.source === 'rule' ? "Nomdagi so'zlarga qarab to'ldirildi. Tekshirib chiqing." : "To'ldirildi. Tekshirib chiqing."))
      toast("Maydonlar to'ldirildi")
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSuggesting(false)
    }
  }

  async function addCategory() {
    const name = await dialog.prompt({ title: 'Yangi kategoriya', label: 'Kategoriya nomi', hint: "Masalan, Oyoq kiyim", ok: "Qo'shish" })
    if (!name) return
    try {
      const cat = await api<Category>('/categories/', { method: 'POST', body: { name } })
      await categories.reload()
      setForm((f) => ({ ...f, category: String(cat.id) }))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (combos.length === 0) {
      setError('Kamida bitta variant tanlang.')
      return
    }
    setBusy(true)
    setError(null)
    const variants = combos.map((v) => {
      const old = existing.find((x) => x.color === v.color && x.size === v.size)
      return old ? { id: old.id, color: v.color, size: v.size } : v
    })
    const body = { ...form, category: form.category ? Number(form.category) : null, variants }
    try {
      const product = await api<Product>(editing ? `/products/${id}/` : '/products/', { method: editing ? 'PATCH' : 'POST', body })
      if (!editing && totalQty > 0 && warehouse) {
        const items = product.variants
          .map((v) => ({ variant: v.id, quantity: Number(qty[key(v.color, v.size)] || 0), unit_cost: form.cost_price }))
          .filter((i) => i.quantity > 0)
        await api('/receipts/', { method: 'POST', body: { warehouse, items, note: 'Boshlang\'ich qoldiq' } })
      }
      toast(editing ? 'Tovar yangilandi' : `"${product.name}" qo'shildi`)
      navigate(`/tovarlar/${product.id}`)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="crumbs">
        <Link to="/tovarlar">Tovarlar</Link> / {editing ? 'Tahrirlash' : 'Yangi tovar'}
      </div>
      <div className="page-head">
        <h1>{editing ? form.name || 'Tahrirlash' : 'Yangi tovar'}</h1>
        <div className="actions">
          <Link className="btn" to={editing ? `/tovarlar/${id}` : '/tovarlar'}>Bekor qilish</Link>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid grid-side">
        <div className="card">
          <h2>Asosiy ma'lumot</h2>
          <div className="field">
            <label htmlFor="pro-nomi">Nomi *</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input id="pro-nomi" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Masalan, Klassik ko'ylak" required />
              {!editing && (
                <button type="button" className="btn" onClick={smartFill} disabled={suggesting || !form.name.trim()} title="Nomidan kategoriya, mavsum, rang va o'lchamlarni taklif qilish">
                  <Icon name="zap" size={16} /> {suggesting ? '…' : "To'ldirish"}
                </button>
              )}
            </div>
            {hint && <span className="hint" role="status">{hint}</span>}
          </div>
          <div className="field">
            <label htmlFor="pro-artikul">Artikul</label>
            <input id="pro-artikul" className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="ART-010" />
          </div>
          <div className="field">
            <label htmlFor="pro-brend">Brend</label>
            <input id="pro-brend" className="input" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="Ixtiyoriy" />
          </div>
          <div className="field">
            <label htmlFor="pro-kategoriya">Kategoriya</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <select id="pro-kategoriya" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="">Tanlanmagan</option>
                {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button type="button" className="btn" onClick={addCategory} title="Yangi kategoriya" aria-label="Yangi kategoriya qo'shish">+</button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="pro-mavsum">Mavsum</label>
            <select id="pro-mavsum" className="input" value={form.season} onChange={(e) => setForm({ ...form, season: e.target.value })}>
              {SEASONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="pro-tannarx-so-m">Tannarx (so'm)</label>
              <input id="pro-tannarx-so-m" className="input" inputMode="numeric" value={form.cost_price ? num(form.cost_price) : ''} onChange={(e) => setForm({ ...form, cost_price: digits(e.target.value) })} placeholder="0" />
            </div>
            <div className="field">
              <label htmlFor="pro-sotish-narxi-so-m">Sotish narxi (so'm)</label>
              <input id="pro-sotish-narxi-so-m" className="input" inputMode="numeric" value={form.sale_price ? num(form.sale_price) : ''} onChange={(e) => setForm({ ...form, sale_price: digits(e.target.value) })} placeholder="0" />
            </div>
          </div>
          {markup !== null && <p className="hint" style={{ marginTop: -6 }}>Ustama: {markup}% · foyda {som(form.sale_price - form.cost_price)} / dona</p>}
          <div className="field">
            <label htmlFor="pro-izoh">Izoh</label>
            <textarea id="pro-izoh" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>

        <div>
          <div className="card">
            <h2>Ranglar</h2>
            <ChipsInput values={colors} onChange={setColors} placeholder="Rang yozing, Enter" suggestions={COLOR_SUGGESTIONS} />
          </div>
          <div className="card">
            <h2>O'lchamlar</h2>
            <div className="chips" style={{ marginBottom: 10 }}>
              {SIZE_PRESETS.map((p) => (
                <button type="button" key={p.label} className="btn btn-sm" onClick={() => setSizes(p.sizes)}>{p.label}: {p.sizes[0]}–{p.sizes.at(-1)}</button>
              ))}
            </div>
            <ChipsInput values={sizes} onChange={setSizes} placeholder="O'lcham yozing, Enter" />
          </div>
          <div className="card">
            <h2>Variantlar · {combos.length} ta</h2>
            <p className="sub" style={{ marginTop: -6 }}>
              {editing
                ? "Keraksiz variantni bosib o'chiring. Qoldig'ini o'zgartirish uchun Kirim yoki sanashdan foydalaning."
                : "Har bir katakka boshlang'ich qoldiqni yozing (ixtiyoriy). Kerak bo'lmagan variantni × bilan o'chiring."}
            </p>
            <div className="matrix-wrap">
              <table className="matrix">
                <thead>
                  <tr>
                    <th />
                    {cols.map((s) => <th key={s}>{s || '—'}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c}>
                      <th className="row-head">{c || '—'}</th>
                      {cols.map((s) => {
                        const off = excluded.has(key(c, s))
                        if (off || editing) {
                          return (
                            <td key={s}>
                              <button type="button" className={`cell ${off ? 'none' : ''}`} style={{ border: off ? undefined : 0, cursor: 'pointer', width: '100%' }} onClick={() => toggle(c, s)} title={off ? "Qo'shish" : "O'chirish"}>
                                {off ? '+' : '✓'}
                              </button>
                            </td>
                          )
                        }
                        return (
                          <td key={s}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                              <input className="input" inputMode="numeric" placeholder="0" value={qty[key(c, s)] ?? ''} onChange={(e) => setQty({ ...qty, [key(c, s)]: e.target.value.replace(/\D/g, '') })} aria-label={`${c} ${s} soni`} />
                              <button type="button" className="link-btn" style={{ color: 'var(--muted)' }} onClick={() => toggle(c, s)} aria-label="Variantni o'chirish">×</button>
                            </div>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!editing && (
              <div className="filters" style={{ marginTop: 14, justifyContent: 'space-between' }}>
                <span>Jami boshlang'ich qoldiq: <b>{totalQty} dona</b></span>
                {(warehouses.data?.length ?? 0) > 1 && (
                  <select className="input" aria-label="Boshlang'ich qoldiq qaysi omborga" style={{ flex: '0 1 200px' }} value={warehouse ?? ''} onChange={(e) => setWarehouse(Number(e.target.value))}>
                    {warehouses.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  )
}
