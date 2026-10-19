import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { phone } from '../format'
import { useApi } from '../hooks'
import type { Category, Warehouse } from '../types'

function SimpleList<T extends { id: number; name: string }>({ title, path, placeholder, extra }: { title: string; path: string; placeholder: string; extra?: (item: T) => string | null }) {
  const { data, reload } = useApi<T[]>(path)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await api(path, { method: 'POST', body: { name: name.trim() } })
      setName('')
      setError(null)
      reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function remove(item: T) {
    if (!confirm(`"${item.name}" o'chirilsinmi?`)) return
    try {
      await api(`${path}${item.id}/`, { method: 'DELETE' })
      reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div className="card">
      <h2>{title}</h2>
      {error && <div className="alert alert-error">{error}</div>}
      <ul className="list">
        {data?.map((item) => (
          <li key={item.id}>
            <span>
              {item.name} {extra?.(item) && <span className="badge badge-ok">{extra(item)}</span>}
            </span>
            <button className="link-btn" style={{ color: 'var(--danger)' }} onClick={() => remove(item)}>O'chirish</button>
          </li>
        ))}
      </ul>
      <form className="chip-add" onSubmit={add} style={{ marginTop: 12 }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} />
        <button className="btn btn-sm btn-primary">Qo'shish</button>
      </form>
    </div>
  )
}

export function SettingsPage() {
  const { user } = useAuth()
  return (
    <>
      <div className="page-head">
        <h1>Sozlamalar</h1>
      </div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Do'kon</h2>
          <dl className="kv">
            <dt>Nomi</dt>
            <dd>{user?.shop.name}</dd>
            <dt>Egasi</dt>
            <dd>{user?.full_name}</dd>
            <dt>Telefon</dt>
            <dd>{user && phone(user.phone)}</dd>
            <dt>Kam qolgan chegarasi</dt>
            <dd>{user?.shop.low_stock_threshold} dona</dd>
          </dl>
        </div>
        <div>
          <SimpleList<Warehouse> title="Do'konlar va omborlar" path="/warehouses/" placeholder="Masalan, 2-do'kon" extra={(w) => (w.is_default ? 'asosiy' : null)} />
          <SimpleList<Category> title="Kategoriyalar" path="/categories/" placeholder="Masalan, Oyoq kiyim" />
        </div>
      </div>
    </>
  )
}
