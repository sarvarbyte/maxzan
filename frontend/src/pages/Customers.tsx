import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { date, phone, som } from '../format'
import { useApi } from '../hooks'
import type { Customer } from '../types'

type HistoryRow = {
  id: number
  created_at: string
  payment: string
  payment_label: string
  total: number
  remaining: number | null
  items: { label: string; quantity: number }[]
}

function CustomerForm({ customer, onDone, onClose }: { customer: Customer | null; onDone: (c: Customer) => void; onClose: () => void }) {
  const [form, setForm] = useState({ name: customer?.name ?? '', phone: customer?.phone ?? '', note: customer?.note ?? '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const path = customer ? `/customers/${customer.id}/` : '/customers/'
      onDone(await api<Customer>(path, { method: customer ? 'PATCH' : 'POST', body: form }))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal onClose={onClose} labelledBy="cust-h">
      <form onSubmit={submit}>
        <h3 id="cust-h">{customer ? 'Mijozni tahrirlash' : "Mijoz qo'shish"}</h3>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="cust-name">Ism</label>
          <input id="cust-name" className="input" required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="cust-phone">Telefon</label>
          <input id="cust-phone" className="input" inputMode="tel" placeholder="+998 90 123 45 67" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="cust-note">Izoh</label>
          <input id="cust-note" className="input" placeholder="Masalan: doimiy mijoz, L o'lcham kiyadi" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Bekor qilish</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
        </div>
      </form>
    </Modal>
  )
}

function CustomerCard({ customer, owner, onEdit, onClose }: { customer: Customer; owner: boolean; onEdit: () => void; onClose: () => void }) {
  const history = useApi<HistoryRow[]>(`/customers/${customer.id}/sales/`)
  return (
    <Modal onClose={onClose} labelledBy="card-h" className="wide">
      <div className="card-head">
        <div>
          <h3 id="card-h" style={{ margin: 0 }}>{customer.name}</h3>
          <span className="sub">{customer.phone ? phone(customer.phone) : 'Telefon yo\'q'}{customer.note && ` · ${customer.note}`}</span>
        </div>
        {owner && <button className="btn btn-sm" onClick={onEdit}>Tahrirlash</button>}
      </div>
      <div className="grid grid-3" style={{ gap: 10, margin: '12px 0' }}>
        <div className="card kpi"><span className="label">Xaridlar</span><b className="value">{customer.purchases} ta</b></div>
        <div className="card kpi"><span className="label">Jami xarid</span><b className="value">{som(customer.spent)}</b></div>
        <div className="card kpi">
          <span className="label">Qarz</span>
          <b className="value" style={customer.debt ? { color: 'var(--danger-text)' } : undefined}>{som(customer.debt)}</b>
          {customer.debt > 0 && <Link to="/nasiya" className="sub">Nasiyaga o'tish →</Link>}
        </div>
      </div>
      <h4 style={{ margin: '8px 0' }}>Xaridlar tarixi</h4>
      {history.loading && !history.data && <div className="loading">Yuklanmoqda…</div>}
      {history.data && history.data.length === 0 && <p className="sub">Hali xarid yo'q.</p>}
      {history.data && history.data.length > 0 && (
        <ul className="list">
          {history.data.map((h) => (
            <li key={h.id} style={{ alignItems: 'flex-start' }}>
              <span>
                {h.items.map((i, n) => <div key={n}>{i.label}{i.quantity > 1 && <b> × {i.quantity}</b>}</div>)}
                <small className="sub">{date(h.created_at)} · {h.payment_label}</small>
              </span>
              <span style={{ textAlign: 'right' }}>
                <b>{som(h.total)}</b>
                {h.remaining !== null && h.remaining > 0 && <div className="badge badge-danger">qarz {som(h.remaining)}</div>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

export function CustomersPage() {
  const { user } = useAuth()
  const owner = user?.role === 'owner'
  const [search, setSearch] = useState('')
  const q = search.trim()
  const { data, error, loading, reload } = useApi<Customer[]>(`/customers/${q ? `?search=${encodeURIComponent(q)}` : ''}`)
  const [form, setForm] = useState<{ customer: Customer | null } | null>(null)
  const [view, setView] = useState<Customer | null>(null)
  const toast = useToast()

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Mijozlar</h1>
          <p>Kim qancha xarid qilgan, oxirgi marta qachon kelgan va qarzi bormi. Mijoz savdoda ism yoki telefon yozilganda avtomatik qo'shiladi.</p>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => setForm({ customer: null })}>
            <Icon name="users" size={18} /> Mijoz qo'shish
          </button>
        </div>
      </div>

      <input className="input" type="search" aria-label="Mijozni qidirish" placeholder="Ism yoki telefon bo'yicha qidirish"
        value={search} onChange={(e) => setSearch(e.target.value)} style={{ marginBottom: 12 }} />

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card">
        {loading && !data && <div className="loading">Yuklanmoqda…</div>}
        {data && data.length === 0 && (
          <div className="empty">
            <b>{q ? 'Mijoz topilmadi' : "Hali mijoz yo'q"}</b>
            {q ? "Boshqa ism yoki raqam bilan qidirib ko'ring." : "Savdoda mijoz ismini yozsangiz yoki shu yerdan qo'shsangiz, ro'yxat to'ladi."}
          </div>
        )}
        {data && data.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Mijoz</th><th className="num">Xaridlar</th><th className="num">Jami xarid</th><th>Oxirgi xarid</th><th className="num">Qarz</th></tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => setView(c)}>
                    <td>
                      <button className="link-btn" style={{ fontWeight: 600 }} onClick={(e) => { e.stopPropagation(); setView(c) }}>{c.name}</button>
                      {c.phone && <div className="sub">{phone(c.phone)}</div>}
                    </td>
                    <td className="num">{c.purchases}</td>
                    <td className="num">{som(c.spent)}</td>
                    <td className="sub">{c.last_purchase ? date(c.last_purchase) : '—'}</td>
                    <td className="num">
                      {c.debt > 0
                        ? <span className="badge badge-danger"><Icon name="alert" size={14} /> {som(c.debt)}</span>
                        : <span className="sub">yo'q</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {view && !form && (
        <CustomerCard customer={view} owner={owner} onClose={() => setView(null)} onEdit={() => setForm({ customer: view })} />
      )}
      {form && (
        <CustomerForm
          customer={form.customer}
          onClose={() => setForm(null)}
          onDone={(c) => {
            setForm(null)
            setView(form.customer ? c : null)
            toast(form.customer ? 'Saqlandi' : `${c.name} qo'shildi`)
            reload()
          }}
        />
      )}
    </>
  )
}
