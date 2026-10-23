import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { StoreSelect } from '../components/Layout'
import { RiskBadge } from '../components/StatusBadge'
import { date, initials, num, som } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import type { AdviceItem, AdviceResponse, RiskLevel, StaleItem, StaleResponse } from '../types'
import { useToast } from '../components/Toast'

const TABS: { value: RiskLevel | ''; label: string }[] = [
  { value: '', label: 'Hammasi' },
  { value: 'high', label: 'Yuqori xavf' },
  { value: 'medium', label: "O'rtacha" },
  { value: 'watch', label: 'Kuzatish' },
]

const ADVICE_TITLE: Record<AdviceItem['action'], string> = {
  discount: 'chegirma',
  transfer: "boshqa do'konga ko'chirish",
  promo: 'aksiya',
  hold: 'kutish',
  return: 'yetkazib beruvchiga qaytarish',
}

function WhyPanel({ item, advice, onApplied }: { item: StaleItem; advice?: AdviceItem; onApplied: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function discount(value: number) {
    setBusy(true)
    try {
      await api('/stale/discount/', { method: 'POST', body: { product: item.product, discount: value } })
      const text = value ? `${item.name}: ${value}% chegirma qo'yildi` : `${item.name}: chegirma olib tashlandi`
      setMsg(value ? `${value}% chegirma qo'yildi. Kassada yangi narx bilan sotiladi.` : 'Chegirma olib tashlandi.')
      toast(text)
      onApplied()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card side-panel">
      <h2>Nega xavfli?</h2>
      <div className="product-cell" style={{ marginBottom: 12 }}>
        <div className="thumb">{initials(item.name)}</div>
        <div>
          <Link to={`/tovarlar/${item.product}`}><b>{item.name}</b></Link>
          <div className="sub">{item.sku} · {item.category}</div>
        </div>
      </div>
      <RiskBadge level={item.level} />
      <ul className="bullets" style={{ marginTop: 12 }}>
        {item.reasons.map((r) => <li key={r}>{r}</li>)}
        <li>{item.quantity} dona · {som(item.value)} (tannarx)</li>
        {item.last_sale && <li className="sub">Oxirgi savdo sanasi: {date(item.last_sale)}</li>}
      </ul>

      {advice ? (
        <div className="reco">
          <span className="advice-src"><Icon name="zap" size={13} /> Aqlli tahlil</span>
          <b style={{ display: 'block', margin: '4px 0' }}>
            Tavsiya: {ADVICE_TITLE[advice.action]}{advice.action === 'discount' ? ` ${advice.discount}%` : ''}{advice.target ? ` (${advice.target})` : ''}.
          </b>
          <p style={{ margin: '0 0 12px', fontSize: 14 }}>{advice.text}</p>
          {advice.action === 'discount' && advice.discount > 0 && (
            <>
              <div className="sub" style={{ marginBottom: 10 }}>
                Taxminiy qaytadigan pul: {som(Math.round((item.expected_return / (100 - item.discount)) * (100 - advice.discount)))}
              </div>
              <button className="btn btn-primary btn-block" disabled={busy || item.current_discount === advice.discount} onClick={() => discount(advice.discount)}>
                {item.current_discount === advice.discount ? 'Chegirma qo\'llangan' : `${advice.discount}% chegirmani qo'llash`}
              </button>
            </>
          )}
          {advice.action === 'transfer' && (
            <Link className="btn btn-primary btn-block" to={`/ombor?product=${item.product}`}>Ko'chirish</Link>
          )}
          {advice.action !== 'transfer' && (
            <Link to={`/ombor?product=${item.product}`} style={{ display: 'block', textAlign: 'center', marginTop: 10, fontSize: 14, fontWeight: 600 }}>
              Boshqa do'konga ko'chirish
            </Link>
          )}
        </div>
      ) : item.action === 'discount' || item.action === 'promo' ? (
        <div className="reco">
          <b>Tavsiya: {item.discount}% chegirma.</b>
          <div className="sub" style={{ margin: '4px 0 12px' }}>
            Taxminiy qaytadigan pul: {som(item.expected_return)}
          </div>
          <button className="btn btn-primary btn-block" disabled={busy || item.current_discount === item.discount} onClick={() => discount(item.discount)}>
            {item.current_discount === item.discount ? 'Chegirma qo\'llangan' : 'Chegirmani qo\'llash'}
          </button>
          <Link to={`/ombor?product=${item.product}`} style={{ display: 'block', textAlign: 'center', marginTop: 10, fontSize: 14, fontWeight: 600 }}>
            Boshqa do'konga ko'chirish
          </Link>
        </div>
      ) : item.action === 'transfer' ? (
        <div className="reco">
          <b>Tavsiya: boshqa do'konga ko'chiring.</b>
          <div className="sub" style={{ margin: '4px 0 12px' }}>Boshqa nuqtada bu tovar tezroq sotilishi mumkin.</div>
          <Link className="btn btn-primary btn-block" to={`/ombor?product=${item.product}`}>Ko'chirish</Link>
        </div>
      ) : (
        <div className="reco">
          <b>Hozircha harakat shart emas.</b>
          <div className="sub" style={{ marginTop: 4 }}>Mavsumi boshlanmoqda, sotuvni kuzatib boring.</div>
        </div>
      )}
      {item.current_discount > 0 && (
        <p className="sub" style={{ marginTop: 10 }}>
          Hozirgi chegirma: {item.current_discount}%.{' '}
          <button className="link-btn" disabled={busy} onClick={() => discount(0)}>Olib tashlash</button>
        </p>
      )}
      {msg && <div className="alert alert-info" style={{ marginTop: 10 }}>{msg}</div>}
    </div>
  )
}

export function StalePage() {
  const { param } = useStore()
  const [params, setParams] = useSearchParams()
  const { data, loading, error, reload } = useApi<StaleResponse>(`/stale/?${param}`)
  const advice = useApi<AdviceResponse>('/advice/')
  const [tab, setTab] = useState<RiskLevel | ''>('')
  const selectedId = Number(params.get('product')) || null
  const items = data?.items.filter((i) => !tab || i.level === tab) ?? []
  const selected = data?.items.find((i) => i.product === selectedId) ?? items[0]

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Astatka</h1>
          <p>Uzoq vaqt sotilmayotgan tovarlar va tavsiyalar</p>
        </div>
        <div className="actions"><StoreSelect /></div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading && !data && <div className="loading">Yuklanmoqda…</div>}
      {data && (
        <>
          <div className="grid grid-3" style={{ marginBottom: 16 }}>
            <div className="card stat kpi danger">
              <span><Icon name="alert" size={16} /> Astatkadagi tovarlar</span>
              <b>{data.summary.count} ta</b>
              <small>yana {data.summary.watch} ta kuzatuvda</small>
            </div>
            <div className="card stat kpi">
              <span><Icon name="wallet" size={16} /> Muzlagan pul</span>
              <b>{som(data.summary.value)}</b>
              <small>tannarx bo'yicha</small>
            </div>
            <div className="card stat kpi">
              <span><Icon name="clock" size={16} /> Mavsumi o'tgan</span>
              <b>{data.summary.past_season} ta</b>
              <small>tovar modeli</small>
            </div>
          </div>

          <div className="legend-row">
            <span><span className="badge badge-danger"><Icon name="alert" size={13} /></span> Yuqori xavf: {data.rules.high_days}+ kun yoki mavsumi o'tgan</span>
            <span><span className="badge badge-low"><Icon name="clock" size={13} /></span> O'rtacha: {data.rules.medium_days}–{data.rules.high_days} kun</span>
            <span><span className="badge badge-out"><Icon name="info" size={13} /></span> Kuzatish: mavsumi kelmoqda</span>
            <Link to="/sozlamalar">Qoidalarni o'zgartirish</Link>
          </div>

          <div className="grid-main" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 300px)' }}>
            <div className="card">
              <div className="card-head">
                <div className="tabs">
                  {TABS.map((t) => (
                    <button key={t.value} aria-pressed={tab === t.value} className={tab === t.value ? 'active' : ''} onClick={() => setTab(t.value)}>
                      {t.label} ({t.value ? data.items.filter((i) => i.level === t.value).length : data.items.length})
                    </button>
                  ))}
                </div>
              </div>
              {items.length === 0 && <div className="empty"><b>Bu toifada tovar yo'q</b>Hammasi joyida.</div>}
              <div className="table-wrap">
                <table className="compact">
                  <thead>
                    <tr>
                      <th>Tovar</th>
                      <th className="num" title="Oxirgi savdodan beri o'tgan kun">Kun</th>
                      <th className="num">Qoldiq</th>
                      <th className="num">Qiymat</th>
                      <th>Holat</th>
                      <th>Tavsiya</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr
                        key={i.product}
                        className={`row-click ${selected?.product === i.product ? 'row-selected' : ''}`}
                        onClick={() => setParams({ product: String(i.product) }, { replace: true })}
                      >
                        <td>
                          <b>{i.name}</b>
                          <div className="sub">{i.sku} · {i.season_label}{i.current_discount > 0 && <> · <span className="discount-tag">−{i.current_discount}%</span></>}</div>
                        </td>
                        <td className="num">{i.days}</td>
                        <td className="num">{num(i.quantity)}</td>
                        <td className="num">{som(i.value)}</td>
                        <td><RiskBadge level={i.level} /></td>
                        <td>{i.action ? <span className="btn btn-sm">{i.action_label}</span> : <span className="sub" style={{ whiteSpace: 'nowrap' }}>{i.action_label}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {selected && <WhyPanel key={selected.product} item={selected} advice={advice.data?.stale[selected.product]} onApplied={reload} />}
          </div>
        </>
      )}
    </>
  )
}
