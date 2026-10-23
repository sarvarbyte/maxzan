import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { StoreSelect } from '../components/Layout'
import { PageSkeleton } from '../components/Motion'
import { num, som } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import type { ReorderResponse } from '../types'

/** Buyurtma rejasi: so'nggi 28 kunlik sotuv tezligi bo'yicha qaysi variant qachon tugaydi. */
export function ReorderPage() {
  const { param } = useStore()
  const { data, error } = useApi<ReorderResponse>(`/advice/reorder/?${param}`)
  const total = data?.items.reduce((s, r) => s + r.cost, 0) ?? 0

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Buyurtma rejasi</h1>
          <p>Sotuv tezligiga qarab qaysi tovar qachon tugashi va nechta olish kerakligi</p>
        </div>
        <div className="actions">
          <StoreSelect />
          <Link className="btn btn-primary" to="/kirim/yangi"><Icon name="inbox" size={18} /> Kirim qilish</Link>
        </div>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {!data && !error && <PageSkeleton cards={3} />}
      {data && (
        <>
          <section className="card advice-card" aria-labelledby="plan-h" style={{ marginBottom: 16 }}>
            <div className="card-head">
              <h2 id="plan-h"><Icon name="zap" size={18} /> Tavsiya</h2>
              <span className={`badge ${data.source === 'rule' ? 'badge-out' : 'badge-ok'}`}>{data.source === 'rule' ? 'qoida bo\'yicha' : 'aqlli tahlil'}</span>
            </div>
            <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{data.summary}</p>
          </section>

          <div className="grid grid-3 stagger" style={{ marginBottom: 16 }}>
            <div className="card kpi">
              <div className="kpi-icon red" aria-hidden="true"><Icon name="alert" /></div>
              <span className="label">{data.lead_days} kun ichida tugaydi</span>
              <b className="value">{data.items.filter((r) => r.urgent).length} ta variant</b>
            </div>
            <div className="card kpi">
              <div className="kpi-icon amber" aria-hidden="true"><Icon name="clock" /></div>
              <span className="label">Buyurtma kerak</span>
              <b className="value">{data.items.length} ta variant</b>
              <small className="sub">{num(data.items.reduce((s, r) => s + r.order_qty, 0))} dona</small>
            </div>
            <div className="card kpi">
              <div className="kpi-icon" aria-hidden="true"><Icon name="wallet" /></div>
              <span className="label">Taxminiy xarid summasi</span>
              <b className="value">{som(total)}</b>
              <small className="sub">tannarx bo'yicha, {data.cover_days} kunlik zaxira</small>
            </div>
          </div>

          <section className="card" aria-labelledby="rows-h">
            <h2 id="rows-h">Variantlar</h2>
            {data.items.length === 0 && <div className="empty"><b>Buyurtma shart emas</b>Sotilayotgan tovarlar kamida 3 haftaga yetadi.</div>}
            {data.items.length > 0 && (
              <div className="table-wrap">
                <table className="compact">
                  <thead>
                    <tr>
                      <th scope="col">Tovar</th>
                      <th scope="col" className="num">Qoldiq</th>
                      <th scope="col" className="num">Kunlik sotuv</th>
                      <th scope="col" className="num">Yetadi</th>
                      <th scope="col" className="num">Olish kerak</th>
                      <th scope="col" className="num">Summa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r) => (
                      <tr key={r.variant}>
                        <td>
                          <Link to={`/tovarlar/${r.product}`} style={{ color: 'inherit' }}>
                            <b>{r.name}</b>
                            <div className="sub">{r.sku} · {r.variant_label || 'Yagona variant'}</div>
                          </Link>
                        </td>
                        <td className="num">{r.quantity}</td>
                        <td className="num">{r.per_day.toFixed(1)}</td>
                        <td className="num">
                          <span className={r.urgent ? 'badge badge-danger' : 'badge badge-low'}>
                            {r.days_left < 1 ? 'tugagan' : `${Math.round(r.days_left)} kun`}
                          </span>
                        </td>
                        <td className="num"><b>{r.order_qty} dona</b></td>
                        <td className="num">{som(r.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="sub" style={{ marginTop: 12, marginBottom: 0 }}>
              Hisob: so'nggi 28 kundagi sotuv ÷ 28 = kunlik sotuv. Olish kerak = kunlik sotuv × ({data.lead_days} kun yetkazish + {data.cover_days} kun zaxira) − qoldiq.
            </p>
          </section>
        </>
      )}
    </>
  )
}
