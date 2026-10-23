import { useState, type ChangeEvent, type FormEvent } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { date, phone } from '../format'
import { useApi } from '../hooks'
import { Icon } from '../components/Icon'
import { useStore } from '../store'
import type { AdviceRun, Category, ProviderStatus, SeasonKey, Shop, Warehouse } from '../types'
import { useToast } from '../components/Toast'
import { useDialog } from '../components/Dialog'

function SimpleList<T extends { id: number; name: string }>({ title, path, placeholder, extra, onChange }: { title: string; path: string; placeholder: string; extra?: (item: T) => string | null; onChange?: () => void }) {
  const { data, reload } = useApi<T[]>(path)
  const dialog = useDialog()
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
      onChange?.()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function remove(item: T) {
    if (!(await dialog.confirm({ title: `"${item.name}" o'chirilsinmi?`, text: "Bog'liq ma'lumotlar bo'lsa, o'chirilmaydi.", ok: "O'chirish", danger: true }))) return
    try {
      await api(`${path}${item.id}/`, { method: 'DELETE' })
      reload()
      onChange?.()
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

const SEASONS: { key: SeasonKey; label: string; icon: string }[] = [
  { key: 'winter', label: 'Qish', icon: 'snow' },
  { key: 'spring', label: 'Bahor', icon: 'flower' },
  { key: 'summer', label: 'Yoz', icon: 'sun' },
  { key: 'autumn', label: 'Kuz', icon: 'leaf' },
]
const MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']

function ShopSettings() {
  const toast = useToast()
  const { user, refresh } = useAuth()
  const [form, setForm] = useState<Shop | null>(user?.shop ?? null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!form) return null
  const owner = user?.role === 'owner'

  function toggleMonth(season: SeasonKey, m: number) {
    if (!form) return
    const next = { ...form.season_months }
    for (const k of Object.keys(next) as SeasonKey[]) next[k] = next[k].filter((x) => x !== m)
    if (!form.season_months[season].includes(m)) next[season] = [...next[season], m].sort((a, b) => a - b)
    setForm({ ...form, season_months: next })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setBusy(true)
    setMsg(null)
    try {
      await api('/auth/shop/', {
        method: 'PATCH',
        body: {
          name: form.name,
          low_stock_threshold: form.low_stock_threshold,
          stale_medium_days: form.stale_medium_days,
          stale_high_days: form.stale_high_days,
          season_months: form.season_months,
        },
      })
      await refresh()
      setMsg({ ok: true, text: 'Saqlandi.' })
      toast('Sozlamalar saqlandi')
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const n = (k: 'low_stock_threshold' | 'stale_medium_days' | 'stale_high_days') => ({
    value: form[k],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: Number(e.target.value.replace(/\D/g, '') || 0) }),
  })

  return (
    <form onSubmit={save}>
      <div className="card">
        <h2>Do'kon ma'lumotlari</h2>
        <div className="field">
          <label htmlFor="set-do-kon-nomi">Do'kon nomi</label>
          <input id="set-do-kon-nomi" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={!owner} />
        </div>
        <dl className="kv">
          <dt>Egasi</dt>
          <dd>{user?.full_name}</dd>
          <dt>Telefon</dt>
          <dd>{user && phone(user.phone)}</dd>
        </dl>
      </div>
      <div className="card">
        <h2>Mavsumlar</h2>
        <p className="sub" style={{ marginTop: -6 }}>Astatka va mavsumiy tavsiyalar shu sozlamaga qarab hisoblanadi.</p>
        {SEASONS.map((s) => (
          <div key={s.key} className="season-row">
            <b style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name={s.icon} size={18} /> {s.label}</b>
            <div className="months">
              {MONTHS.map((label, i) => {
                const m = i + 1
                const on = form.season_months[s.key].includes(m)
                const taken = !on && Object.values(form.season_months).some((list) => list.includes(m))
                return (
                  <button type="button" key={m} className={on ? 'on' : taken ? 'taken' : ''} onClick={() => owner && toggleMonth(s.key, m)}>
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Astatka chegarasi</h2>
        <div className="grid grid-3" style={{ gap: 12 }}>
          <div className="field">
            <label htmlFor="set-o-rtacha-xavf-kun">O'rtacha xavf (kun)</label>
            <input id="set-o-rtacha-xavf-kun" className="input" inputMode="numeric" {...n('stale_medium_days')} disabled={!owner} />
          </div>
          <div className="field">
            <label htmlFor="set-yuqori-xavf-kun">Yuqori xavf (kun)</label>
            <input id="set-yuqori-xavf-kun" className="input" inputMode="numeric" {...n('stale_high_days')} disabled={!owner} />
          </div>
          <div className="field">
            <label htmlFor="set-kam-qolgan-dona">Kam qolgan (dona)</label>
            <input id="set-kam-qolgan-dona" className="input" inputMode="numeric" {...n('low_stock_threshold')} disabled={!owner} />
          </div>
        </div>
        {msg && <div className={`alert ${msg.ok ? 'alert-info' : 'alert-error'}`}>{msg.text}</div>}
        {owner && (
          <div style={{ textAlign: 'right' }}>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
          </div>
        )}
      </div>
    </form>
  )
}

const PROVIDER_LABEL: Record<string, string> = { groq: 'Groq', gemini: 'Google Gemini', openrouter: 'OpenRouter' }

function AISettings() {
  const toast = useToast()
  const { user } = useAuth()
  const { data, reload } = useApi<{ providers: ProviderStatus[]; runs: { stale: AdviceRun; reorder: AdviceRun } }>('/advice/status/')
  const configured = data?.providers.filter((p) => p.configured).length ?? 0

  async function refreshNow() {
    try {
      const r = await api<{ started: boolean }>('/advice/refresh/', { method: 'POST' })
      toast(r.started ? 'Tavsiyalar fonda yangilanmoqda' : 'Yangilash allaqachon ketmoqda yoki AI sozlanmagan')
      setTimeout(reload, 4000)
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <h2>Aqlli tavsiyalar (AI)</h2>
        <span className={`badge ${configured ? 'badge-ok' : 'badge-out'}`}>{configured ? `${configured} ta ulangan` : 'ulanmagan'}</span>
      </div>
      <p className="sub" style={{ marginTop: -6 }}>
        Navbat: birinchisi band bo'lsa keyingisiga o'tiladi. Hammasi ishlamasa, qoidaga asoslangan tavsiyalar ko'rsatiladi. Tavsiyalar fonda har 3 soatda yangilanadi.
      </p>
      {data?.providers.map((p, i) => (
        <div key={p.name} className="ai-row">
          <span className="sub" style={{ width: 18 }}>{i + 1}.</span>
          <span style={{ flex: 1 }}>
            <b>{PROVIDER_LABEL[p.name] ?? p.name}</b>
            <div className="sub">{p.model}</div>
          </span>
          {!p.configured ? (
            <span className="badge badge-out">kalit yo'q</span>
          ) : p.cooling_down ? (
            <span className="badge badge-low" title={p.last_error ?? ''}><Icon name="clock" size={13} /> band, kutilmoqda</span>
          ) : p.last_ok === false ? (
            <span className="badge badge-danger" title={p.last_error ?? ''}>xato: {p.last_error}</span>
          ) : (
            <span className="badge badge-ok"><Icon name="check" size={13} /> tayyor{p.last_ms ? ` · ${p.last_ms} ms` : ''}</span>
          )}
        </div>
      ))}
      {data?.runs.stale && (
        <p className="sub">
          Oxirgi yangilash: {date(data.runs.stale.finished_at)} · {data.runs.stale.ok ? `manba: ${data.runs.stale.provider || 'qoida'}` : 'AI javob bermadi, qoida ishlatildi'}
        </p>
      )}
      {!configured && (
        <div className="alert alert-info">
          Ulash uchun <code>backend/.env</code> fayliga kalitlarni yozing (<code>GROQ_API_KEY</code>, <code>GEMINI_API_KEY</code>, <code>OPENROUTER_API_KEY</code>) va ilovani qayta oching. Bittasi ham yetadi.
        </div>
      )}
      {user?.role === 'owner' && configured > 0 && (
        <button className="btn btn-block" onClick={refreshNow}><Icon name="zap" size={16} /> Tavsiyalarni hozir yangilash</button>
      )}
    </div>
  )
}

export function SettingsPage() {
  const store = useStore()
  return (
    <>
      <div className="page-head">
        <h1>Sozlamalar</h1>
      </div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <ShopSettings />
        <div>
          <SimpleList<Warehouse> title="Do'konlar va omborlar" path="/warehouses/" placeholder="Masalan, 2-do'kon" extra={(w) => (w.is_default ? 'asosiy' : null)} onChange={store.reload} />
          <SimpleList<Category> title="Kategoriyalar" path="/categories/" placeholder="Masalan, Oyoq kiyim" />
          <AISettings />
        </div>
      </div>
    </>
  )
}
