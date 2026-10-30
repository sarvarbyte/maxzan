import { useEffect, useState } from 'react'
import { api } from '../api'
import { phone as fmtPhone, som } from '../format'
import { NO_CUSTOMER, type Customer, type PickedCustomer } from '../types'
import { Icon } from './Icon'

/** Ism yoki telefon bo'yicha mijozni topadi. Topilmasa, yozilgan ism bilan yangi mijoz yaratiladi. */
export function CustomerPicker({ value, onChange, required }: { value: PickedCustomer; onChange: (c: PickedCustomer) => void; required?: boolean }) {
  const [results, setResults] = useState<Customer[]>([])
  const [open, setOpen] = useState(false)
  const q = value.name.trim()

  useEffect(() => {
    if (value.id || q.length < 2) return
    const t = setTimeout(() => {
      api<Customer[]>(`/customers/?search=${encodeURIComponent(q)}`).then((r) => setResults(r.slice(0, 6)), () => setResults([]))
    }, 250)
    return () => clearTimeout(t)
  }, [q, value.id])

  if (value.id) {
    return (
      <div className="card" style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <Icon name="users" size={18} />
        <span style={{ flex: 1 }}>
          <b>{value.name}</b>
          {value.phone && <span className="sub"> · {fmtPhone(value.phone)}</span>}
        </span>
        <button type="button" className="link-btn" onClick={() => onChange(NO_CUSTOMER)}>O'zgartirish</button>
      </div>
    )
  }

  return (
    <div className="grid" style={{ gap: 8, position: 'relative' }}>
      <input
        className="input"
        aria-label="Mijoz ismi yoki telefoni"
        required={required}
        placeholder={required ? 'Mijoz ismi yoki telefoni *' : 'Mijoz (ixtiyoriy): ism yoki telefon'}
        value={value.name}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => { onChange({ ...value, name: e.target.value }); setOpen(true) }}
      />
      {open && q.length >= 2 && results.length > 0 && (
        <ul className="list card" role="listbox" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: 48, padding: '4px 12px' }}>
          {results.map((c) => (
            <li key={c.id} role="option" aria-selected={false} style={{ cursor: 'pointer' }}
              onMouseDown={() => { onChange({ id: c.id, name: c.name, phone: c.phone }); setOpen(false) }}>
              <span><b>{c.name}</b> {c.phone && <span className="sub">{fmtPhone(c.phone)}</span>}</span>
              {c.debt > 0 && <span className="badge badge-danger">qarz {som(c.debt)}</span>}
            </li>
          ))}
        </ul>
      )}
      {q && (
        <input className="input" aria-label="Mijoz telefoni" placeholder="Telefon (yangi mijoz uchun)" inputMode="tel"
          value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} />
      )}
    </div>
  )
}
