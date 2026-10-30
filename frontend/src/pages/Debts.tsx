import { Fragment, useState } from 'react'
import { api } from '../api'
import { useDialog } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { date, phone, som } from '../format'
import { useApi } from '../hooks'

/** Nasiya cheki. Backend: /api/debts/ (egasi va sotuvchi). */
type Debt = {
  id: number
  customer_name: string
  customer_phone: string
  created_at: string
  warehouse_name: string
  seller_name: string | null
  total: number
  paid: number
  remaining: number
  items: { label: string; quantity: number; price: number }[]
  payments: { id: number; amount: number; note: string; created_by_name: string | null; created_at: string }[]
}

type Group = { key: string; name: string; phone: string; oldest: string; paid: number; remaining: number; debts: Debt[] }

const TABS = [
  { value: 'open', label: 'Ochiq' },
  { value: 'closed', label: 'Yopilgan' },
] as const

/** Shu kundan oshgan qarz "uzoq kutilgan" deb belgilanadi. */
const LONG_DAYS = 30

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
}

export function DebtsPage() {
  const [tab, setTab] = useState<'open' | 'closed'>('open')
  const { data, error, loading, reload } = useApi<Debt[]>(`/debts/?status=${tab}`)
  const [expanded, setExpanded] = useState<string | null>(null)
  const dialog = useDialog()
  const toast = useToast()

  const total = data?.reduce((sum, d) => sum + d.remaining, 0) ?? 0
  const who = (d: Debt) => `${d.customer_name}|${d.customer_phone}`
  const customers = new Set(data?.map(who)).size
  // Mijoz bo'yicha sanaymiz (bitta mijozda bir nechta nasiya cheki bo'lishi mumkin)
  const longCustomers = new Set(data?.filter((d) => daysSince(d.created_at) > LONG_DAYS).map(who)).size

  // Mijoz bo'yicha guruhlash: bitta odamning barcha nasiya cheklari bitta qatorda.
  const groups = Object.values(
    (data ?? []).reduce<Record<string, Group>>((acc, d) => {
      const key = who(d)
      const g = (acc[key] ??= { key, name: d.customer_name, phone: d.customer_phone, oldest: d.created_at, paid: 0, remaining: 0, debts: [] })
      g.debts.push(d)
      g.paid += d.paid
      g.remaining += d.remaining
      if (d.created_at < g.oldest) g.oldest = d.created_at
      return acc
    }, {}),
  ).sort((a, b) => b.remaining - a.remaining) // eng katta qarzdor birinchi

  async function pay(d: Debt) {
    const raw = await dialog.prompt({
      title: `${d.customer_name}: to'lov`,
      label: "To'lov summasi (so'm)",
      value: String(d.remaining),
      hint: `Qolgan qarz: ${som(d.remaining)}. Qisman to'lash ham mumkin.`,
    })
    if (raw === null) return
    const amount = Number(raw.replace(/\D/g, ''))
    if (!amount) {
      toast("Summani raqam bilan kiriting", 'error')
      return
    }
    try {
      const res = await api<Debt>(`/debts/${d.id}/pay/`, { method: 'POST', body: { amount } })
      toast(res.remaining > 0 ? `${som(amount)} qabul qilindi. Qoldi: ${som(res.remaining)}` : `${d.customer_name}: qarz to'liq yopildi`)
      reload()
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Nasiya</h1>
          <p>Mijozlar bo'yicha qarz. Eng katta qarzdor birinchi turadi, cheklarni ko'rish uchun qatorni oching.</p>
        </div>
        <div className="tabs" role="group" aria-label="Nasiya holati">
          {TABS.map((t) => (
            <button key={t.value} aria-pressed={tab === t.value} className={tab === t.value ? 'active' : ''} onClick={() => { setTab(t.value); setExpanded(null) }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'open' && data && data.length > 0 && (
        <section className="grid grid-2" aria-label="Jami nasiya" style={{ marginBottom: 16 }}>
          <div className="card kpi">
            <span className="label">Jami qarz</span>
            <b className="value">{som(total)}</b>
            <small className="sub">{data.length} ta chek</small>
          </div>
          <div className="card kpi">
            <span className="label">Qarzdor mijozlar</span>
            <b className="value">{customers} ta</b>
            <small className="sub">
              {longCustomers > 0 ? `${customers} tadan ${longCustomers} tasining qarzi ${LONG_DAYS} kundan oshgan` : `Hech kimning qarzi ${LONG_DAYS} kundan oshmagan`}
            </small>
          </div>
        </section>
      )}

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card">
        {loading && !data && <div className="loading">Yuklanmoqda…</div>}
        {data && data.length === 0 && (
          <div className="empty">
            <b>{tab === 'open' ? "Ochiq nasiya yo'q" : "Yopilgan nasiya yo'q"}</b>
            {tab === 'open' ? "Savdo oynasida to'lov turini \"Nasiya\" qilib tanlasangiz, chek shu yerda paydo bo'ladi." : "To'liq to'langan nasiyalar shu yerda ko'rinadi."}
          </div>
        )}
        {data && data.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Mijoz</th><th>Eng eski qarz</th><th className="num">Cheklar</th><th className="num">To'langan</th><th className="num">Qoldiq</th><th /></tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const days = daysSince(g.oldest)
                  const long = tab === 'open' && days > LONG_DAYS
                  const open = expanded === g.key
                  return (
                    <Fragment key={g.key}>
                      <tr>
                        <td>
                          <b>{g.name}</b>
                          {g.phone && <div className="sub">{phone(g.phone)}</div>}
                        </td>
                        <td>
                          {long
                            ? <span className="badge badge-danger"><Icon name="alert" size={14} /> {days} kun</span>
                            : <span className="sub">{days} kun oldin</span>}
                        </td>
                        <td className="num">{g.debts.length} ta</td>
                        <td className="num">{som(g.paid)}</td>
                        <td className="num"><b>{som(g.remaining)}</b></td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="btn btn-sm" aria-expanded={open} onClick={() => setExpanded(open ? null : g.key)}>
                            {open ? 'Yopish' : 'Cheklar'}
                          </button>
                        </td>
                      </tr>
                      {open && g.debts.map((d) => (
                        <tr key={d.id} className="sub-row">
                          <td style={{ paddingLeft: 28 }}>
                            {d.items.map((i, n) => (
                              <div key={n}>{i.label}{i.quantity > 1 && <b> × {i.quantity}</b>}</div>
                            ))}
                            {d.payments.length > 0 && (
                              <div className="sub">
                                {d.payments.map((p) => `${som(p.amount)} (${date(p.created_at)})`).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="sub">{date(d.created_at)}</td>
                          <td className="num">{som(d.total)}</td>
                          <td className="num">{som(d.paid)}</td>
                          <td className="num">{som(d.remaining)}</td>
                          <td style={{ textAlign: 'right' }}>
                            {d.remaining > 0
                              ? <button className="btn btn-sm btn-primary" onClick={() => pay(d)}><Icon name="wallet" size={16} /> To'lov</button>
                              : <span className="badge badge-ok"><Icon name="check" size={14} /> Yopilgan</span>}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
