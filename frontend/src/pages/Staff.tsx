import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { useDialog } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { date, phone } from '../format'
import { useApi } from '../hooks'

/** Do'kon xodimi (sotuvchi). Backend: /api/auth/staff/ (faqat egasi). */
type StaffMember = {
  id: number
  phone: string
  full_name: string
  role: 'seller'
  is_active: boolean
  date_joined: string
}

function StaffForm({ onDone, onClose }: { onDone: (s: StaffMember) => void; onClose: () => void }) {
  const [form, setForm] = useState({ full_name: '', phone: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onDone(await api<StaffMember>('/auth/staff/', { method: 'POST', body: form }))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal onClose={onClose} labelledBy="staff-h">
      <form onSubmit={submit}>
        <h3 id="staff-h">Sotuvchi qo'shish</h3>
        <p className="sub">Sotuvchi shu telefon va parol bilan tizimga kiradi.</p>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="staff-name">Ism</label>
          <input id="staff-name" className="input" required autoFocus value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="staff-phone">Telefon</label>
          <input id="staff-phone" className="input" required inputMode="tel" placeholder="+998 90 123 45 67"
            value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="staff-pass">Parol</label>
          <input id="staff-pass" className="input" required type="password" minLength={6} autoComplete="new-password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <small className="sub">Kamida 6 belgi, faqat raqam bo'lmasin. Parolni sotuvchiga o'zingiz ayting.</small>
        </div>
        <div className="actions" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Bekor qilish</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Qo\'shish'}</button>
        </div>
      </form>
    </Modal>
  )
}

export function StaffPage() {
  const { data, error, loading, reload } = useApi<StaffMember[]>('/auth/staff/')
  const [open, setOpen] = useState(false)
  const dialog = useDialog()
  const toast = useToast()

  async function toggle(s: StaffMember) {
    if (s.is_active) {
      const ok = await dialog.confirm({
        title: `${s.full_name} bloklansinmi?`,
        text: "U tizimga kira olmaydi. Uning cheklari tarixda saqlanib qoladi, keyin qayta faollashtirish mumkin.",
        ok: 'Bloklash',
        danger: true,
      })
      if (!ok) return
    }
    await api(`/auth/staff/${s.id}/`, { method: 'PATCH', body: { is_active: !s.is_active } })
    toast(s.is_active ? `${s.full_name} bloklandi` : `${s.full_name} faollashtirildi`)
    reload()
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Xodimlar</h1>
          <p>Sotuvchilar faqat Bosh sahifa, Tovarlar va Savdo bo'limlarini ko'radi. Tannarx va foyda ularga ko'rinmaydi.</p>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => setOpen(true)}>
            <Icon name="users" size={18} /> Sotuvchi qo'shish
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card">
        {loading && !data && <div className="loading">Yuklanmoqda…</div>}
        {data && data.length === 0 && (
          <div className="empty">
            <b>Hali sotuvchi yo'q</b>
            Do'konda siz yo'qligingizda savdo qiladigan odamni qo'shing.
          </div>
        )}
        {data && data.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Ism</th><th>Telefon</th><th>Holat</th><th>Qo'shilgan</th><th /></tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.full_name}</b></td>
                    <td>{phone(s.phone)}</td>
                    <td>
                      {s.is_active
                        ? <span className="badge badge-ok"><Icon name="check" size={14} /> Faol</span>
                        : <span className="badge badge-out"><Icon name="x" size={14} /> Bloklangan</span>}
                    </td>
                    <td className="sub">{date(s.date_joined)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className={`btn btn-sm ${s.is_active ? '' : 'btn-primary'}`} onClick={() => toggle(s)}>
                        {s.is_active ? 'Bloklash' : 'Faollashtirish'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && (
        <StaffForm
          onClose={() => setOpen(false)}
          onDone={(s) => { setOpen(false); toast(`${s.full_name} qo'shildi`); reload() }}
        />
      )}
    </>
  )
}
