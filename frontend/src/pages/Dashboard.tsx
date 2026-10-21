import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { RevenueChart } from '../components/Charts'
import { Icon } from '../components/Icon'
import { StoreSelect } from '../components/Layout'
import { RiskBadge } from '../components/StatusBadge'
import { initials, num, som } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import type { Dashboard } from '../types'

const ATTENTION_ICON = { low: 'box', stale: 'tag', credit: 'wallet' } as const

export function DashboardPage() {
  const { user } = useAuth()
  const { param } = useStore()
  const { data, loading, error } = useApi<Dashboard>(`/dashboard/?${param}`)
  const today = new Date().toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' })

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Bosh sahifa</h1>
          <p>Bugun, {today} · grafik so'nggi 14 kun bo'yicha</p>
        </div>
        <div className="actions">
          <StoreSelect />
          <Link className="btn" to="/kirim/yangi">Kirim qilish</Link>
          <Link className="btn btn-primary" to="/savdo">
            <Icon name="cart" size={18} /> Savdo
          </Link>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading && !data && <div className="loading">Yuklanmoqda…</div>}

      {data && data.inventory.models === 0 && data.today.checks === 0 && (
        <div className="card empty">
          <b>Xush kelibsiz, {user?.full_name}!</b>
          Birinchi tovaringizni rang va o'lchamlari bilan qo'shing.
          <div style={{ marginTop: 14 }}>
            <Link className="btn btn-primary" to="/tovarlar/yangi">+ Yangi tovar</Link>
          </div>
        </div>
      )}

      {data && (data.inventory.models > 0 || data.today.checks > 0) && (
        <>
          {data.attention.length > 0 && (
            <>
              <h2 style={{ marginBottom: 10 }}>Bugun e'tibor bering</h2>
              <div className="attention">
                {data.attention.map((a) => (
                  <Link key={a.kind} to={a.link} className="attention-item">
                    <span className={`ico ico-${a.kind}`}>
                      <Icon name={ATTENTION_ICON[a.kind]} />
                    </span>
                    <span>
                      <b>{a.text}</b>
                      <small>{a.action} →</small>
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}

          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <div className="card stat kpi">
              <span><Icon name="box" size={16} /> Ombordagi tovarlar</span>
              <b>{num(data.inventory.units)} dona</b>
              <small>{num(data.inventory.models)} model · {som(data.inventory.value)} (tannarx)</small>
            </div>
            <div className="card stat kpi">
              <span><Icon name="cart" size={16} /> Bugungi tushum</span>
              <b>{som(data.today.revenue)}</b>
              <small>
                {data.today.checks} ta chek
                {data.today.revenue_change !== null && (
                  <span className={data.today.revenue_change >= 0 ? 'up' : 'down'}>
                    {' '}· {data.today.revenue_change >= 0 ? '+' : ''}{data.today.revenue_change}% kechagiga nisbatan
                  </span>
                )}
              </small>
            </div>
            <div className="card stat kpi">
              <span><Icon name="wallet" size={16} /> Bugungi foyda{data.today.missing_cost > 0 && ' (taxminiy)'}</span>
              <b>{som(data.today.profit)}</b>
              <small>
                {data.missing_cost_products > 0
                  ? `${data.missing_cost_products} ta tovarda tannarx yo'q`
                  : `o'rtacha chek ${som(data.today.avg_check)}`}
              </small>
            </div>
            <Link to="/astatka" className="card stat kpi danger" style={{ color: 'inherit' }}>
              <span><Icon name="alert" size={16} /> Astatka xavfida</span>
              <b>{data.stale.count} ta</b>
              <small>{som(data.stale.value)}lik tovar · ko'rish →</small>
            </Link>
          </div>

          <div className="grid-main stretch" style={{ marginBottom: 16 }}>
            <div className="card">
              <div className="card-head">
                <h2>Tushum va foyda</h2>
                <Link to="/hisobotlar">Hisobotlar →</Link>
              </div>
              <div className="chart-fill">
                <RevenueChart data={data.series} height={240} />
              </div>
            </div>
            <div className="card">
              <div className="card-head">
                <h2>Kam qolgan tovarlar</h2>
                <Link to="/tovarlar?status=low">Barchasi ({data.low_stock.count})</Link>
              </div>
              {data.low_stock.items.length === 0 && <p className="sub">Hozircha tugayotgan tovar yo'q.</p>}
              <ul className="list mini-list">
                {data.low_stock.items.map((i) => (
                  <li key={i.variant}>
                    <Link to={`/tovarlar/${i.product}`} className="product-cell" style={{ color: 'inherit', minWidth: 0 }}>
                      <div className="thumb">{initials(i.name)}</div>
                      <div style={{ minWidth: 0 }}>
                        <b>{i.name}</b>
                        <div className="sub">{i.variant_label || 'Yagona variant'}</div>
                      </div>
                    </Link>
                    <span className={i.quantity === 0 ? 'qty-danger' : 'qty-warn'} style={{ whiteSpace: 'nowrap' }}>
                      {i.quantity === 0 ? 'Tugadi' : `${i.quantity} ta qoldi`}
                    </span>
                  </li>
                ))}
              </ul>
              {data.low_stock.count > 0 && (
                <Link className="btn btn-sm btn-block" to="/kirim/yangi" style={{ marginTop: 8 }}>Buyurtma / kirim qilish</Link>
              )}
            </div>
          </div>

          <div className="grid-main">
            <div className="card">
              <div className="card-head">
                <h2>Astatka xavfidagi tovarlar</h2>
                <Link to="/astatka">Barchasini ko'rish ({data.stale.count}) →</Link>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tovar</th>
                      <th className="num">Sotilmagan kun</th>
                      <th className="num">Qoldiq</th>
                      <th className="num">Qiymat (tannarx)</th>
                      <th>Holat</th>
                      <th>Tavsiya</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stale.top.map((s) => (
                      <tr key={s.product}>
                        <td>
                          <Link to={`/tovarlar/${s.product}`} style={{ color: 'inherit' }}>
                            <b>{s.name}</b>
                            <div className="sub">{s.sku} · {s.season_label}</div>
                          </Link>
                        </td>
                        <td className="num">{s.days}</td>
                        <td className="num">{s.quantity} dona</td>
                        <td className="num">{som(s.value)}</td>
                        <td><RiskBadge level={s.level} /></td>
                        <td>
                          {s.action ? (
                            <Link className="btn btn-sm" to={`/astatka?product=${s.product}`}>{s.action_label}</Link>
                          ) : (
                            <span className="sub">{s.action_label}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <div className="card">
                <div className="card-head">
                  <h2>Ombor holati</h2>
                  <Link to="/ombor">Ombor →</Link>
                </div>
                <ul className="list">
                  {data.warehouses.map((w) => (
                    <li key={w.id}>
                      <span>
                        <b>{w.name}</b>
                        <div className="sub">{som(w.value)} · {w.low} ta kam qolgan</div>
                      </span>
                      <b style={{ whiteSpace: 'nowrap' }}>{num(w.units)} dona</b>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card">
                <h2>Mavsumiy ogohlantirish</h2>
                <div className="season-box">
                  <span className="ico"><Icon name={data.season.next === 'winter' ? 'snow' : 'sun'} /></span>
                  <div>
                    <b>{data.season.next_label} mavsumi yaqinlashmoqda.</b>
                    {data.season.past_value > 0 && (
                      <p className="sub" style={{ margin: '4px 0 0' }}>
                        Mavsumi o'tgan ({data.season.past_labels.join(', ').toLowerCase()}) tovarlar: {som(data.season.past_value)} qoldiq.
                      </p>
                    )}
                    <Link to="/astatka" style={{ fontSize: 14, fontWeight: 600 }}>Tafsilotlarni ko'rish →</Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
