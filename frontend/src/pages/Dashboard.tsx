import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { ChangeChip, RevenueChart } from '../components/Charts'
import { Donut } from '../components/Donut'
import { Icon } from '../components/Icon'
import { StoreSelect } from '../components/Layout'
import { LogoMark } from '../components/Logo'
import { CountUp, PageSkeleton } from '../components/Motion'
import { Sparkline } from '../components/Sparkline'
import { RiskBadge } from '../components/StatusBadge'
import { date, initials, longDate, num, som } from '../format'
import { useApi } from '../hooks'
import { useStore } from '../store'
import type { Dashboard, Movement, Page } from '../types'

const ATTENTION_ICON = { low: 'box', stale: 'tag', credit: 'wallet' } as const
const MOVE_ICON: Record<Movement['kind'], { icon: string; cls: string; sign: string }> = {
  receipt: { icon: 'arrowDown', cls: 'ico-ok', sign: '+' },
  sale: { icon: 'cart', cls: 'ico-stale', sign: '' },
  adjust: { icon: 'info', cls: 'ico-low', sign: '' },
  transfer: { icon: 'transfer', cls: 'badge-blue', sign: '' },
}
const short = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.0', '').replace('.', ',')} mlrd`
    : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '').replace('.', ',')} mln`
      : num(n)

function greeting(h = new Date().getHours()) {
  if (h >= 5 && h < 11) return 'Xayrli tong'
  if (h >= 11 && h < 17) return 'Xayrli kun'
  if (h >= 17 && h < 22) return 'Xayrli kech'
  return 'Xayrli tun'
}

function Trend({ value }: { value: number | null }) {
  if (value === null) return null
  const cls = value > 0 ? '' : value < 0 ? 'down' : 'neutral'
  return (
    <span className={`trend ${cls}`}>
      <Icon name={value >= 0 ? 'arrowUp' : 'arrowDown'} size={12} />
      {Math.abs(value)}% <span className="sr-only">kechagiga nisbatan</span>
    </span>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const owner = user?.role === 'owner'
  const { param } = useStore()
  const { data, error } = useApi<Dashboard>(`/dashboard/?${param}`)
  const moves = useApi<Page<Movement>>(`/movements/?page_size=6&${param}`)

  return (
    <>
      <section className="hero" aria-labelledby="hero-h">
        <div>
          <span className="hero-chip"><Icon name="clock" size={14} /> {longDate()}</span>
          <h1 id="hero-h" style={{ marginTop: 12 }}>{greeting()}, {user?.full_name || 'do\'kon egasi'}!</h1>
          <p>Do'koningizning bugungi holati</p>
          {data && (
            <>
              <div className="big"><CountUp value={data.today.revenue} format={som} /></div>
              <p style={{ marginTop: 0 }}>
                bugungi tushum · {data.today.checks} ta chek
                {data.today.revenue_change !== null && ` · kechagidan ${data.today.revenue_change >= 0 ? '+' : ''}${data.today.revenue_change}%`}
              </p>
            </>
          )}
          <div className="actions">
            <Link className="btn btn-primary" to="/savdo"><Icon name="cart" size={18} /> Savdo qilish</Link>
            <Link className="btn" to="/kirim/yangi"><Icon name="inbox" size={18} /> Kirim</Link>
            <StoreSelect />
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="cube" style={{ right: '8%', top: 0 }}><LogoMark size={92} /></span>
          <span className="cube c2" style={{ right: '42%', top: 20 }}><LogoMark size={58} /></span>
          <span className="cube c3" style={{ right: '28%', top: -6 }}><LogoMark size={40} /></span>
          {data && <div className="hero-spark"><Sparkline values={data.series.map((d) => d.revenue)} color="#7FE7B8" height={110} /></div>}
        </div>
      </section>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {!data && !error && <PageSkeleton />}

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
            <section aria-labelledby="att-h" style={{ marginBottom: 16 }}>
              <h2 id="att-h" style={{ marginBottom: 10 }}>Bugun e'tibor bering</h2>
              <div className="attention stagger">
                {data.attention.map((a) => (
                  <Link key={a.kind} to={a.link} className="attention-item">
                    <span className={`ico ico-${a.kind}`} aria-hidden="true"><Icon name={ATTENTION_ICON[a.kind]} /></span>
                    <span>
                      <b>{a.text}</b>
                      <small>{a.action} →</small>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section aria-label="Asosiy ko'rsatkichlar" className="grid grid-4 stagger" style={{ marginBottom: 16 }}>
            <div className="card kpi">
              <div className="kpi-icon" aria-hidden="true"><Icon name="box" /></div>
              <span className="label">Ombordagi tovarlar</span>
              <b className="value"><CountUp value={data.inventory.units} format={(n) => `${num(n)} dona`} /></b>
              <small className="sub">{num(data.inventory.models)} model{owner && ` · ${short(data.inventory.value)} so'm`}</small>
            </div>
            <div className="card kpi">
              <div className="kpi-icon dark" aria-hidden="true"><Icon name="cart" /></div>
              <span className="label">Bugungi tushum</span>
              <b className="value"><CountUp value={data.today.revenue} format={som} /></b>
              <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <Trend value={data.today.revenue_change} />
                <small className="sub">{data.today.checks} ta chek</small>
              </span>
              <div className="kpi-spark"><Sparkline values={data.series.map((d) => d.revenue)} color="#087F5B" label="14 kunlik tushum trendi" /></div>
            </div>
            {owner && (<div className="card kpi">
              <div className="kpi-icon" aria-hidden="true"><Icon name="wallet" /></div>
              <span className="label">Bugungi foyda{data.today.missing_cost > 0 && ' (taxminiy)'}</span>
              <b className="value"><CountUp value={data.today.profit} format={som} /></b>
              <small className="sub">
                {data.missing_cost_products > 0 ? `${data.missing_cost_products} ta tovarda tannarx yo'q` : `o'rtacha chek ${som(data.today.avg_check)}`}
              </small>
              <div className="kpi-spark"><Sparkline values={data.series.map((d) => d.profit)} color="#2ECC8A" label="14 kunlik foyda trendi" /></div>
            </div>)}
            {owner && <Link to="/astatka" className="card kpi" style={{ color: 'inherit' }}>
              <div className="kpi-icon red" aria-hidden="true"><Icon name="alert" /></div>
              <span className="label">Astatka xavfida</span>
              <b className="value" style={{ color: 'var(--danger-text)' }}><CountUp value={data.stale.count} format={(n) => `${n} ta`} /></b>
              <small className="sub">{short(data.stale.value)} so'mlik tovar · ko'rish →</small>
            </Link>}
          </section>

          <div className="grid-main stretch stagger" style={{ marginBottom: 16 }}>
            {owner && <section className="card" aria-labelledby="chart-h">
              <div className="card-head" style={{ flexWrap: 'wrap' }}>
                <h2 id="chart-h">Savdo va foyda</h2>
                <Link to="/hisobotlar">So'nggi 14 kun · Hisobotlar →</Link>
              </div>
              <div className="change-row" style={{ marginTop: -6, marginBottom: 12 }}>
                <ChangeChip label="Tushum" value={data.series_compare.change.revenue} partial={data.series_compare.partial} />
                <ChangeChip label="Foyda" value={data.series_compare.change.profit} partial={data.series_compare.partial} />
                <span className="sub">so'nggi 14 to'liq kun oldingi 14 kunga nisbatan</span>
              </div>
              <div className="chart-fill"><RevenueChart data={data.series} height={230} trend={data.series_trend} /></div>
            </section>}
            <section className="card" aria-labelledby="cat-h">
              <div className="card-head">
                <h2 id="cat-h">Kategoriyalar bo'yicha</h2>
                <span className="sub">30 kun</span>
              </div>
              <Donut title="Kategoriyalar bo'yicha tushum" rows={data.categories.map((c) => ({ label: c.name, value: c.revenue }))} format={(n) => `${short(n)}`} />
            </section>
          </div>

          <div className="grid-3 stagger" style={{ marginBottom: 16 }}>
            <section className="card" aria-labelledby="low-h">
              <div className="card-head">
                <h2 id="low-h">Kam qolgan tovarlar</h2>
                {owner && <Link to="/buyurtma">Buyurtma rejasi →</Link>}
              </div>
              {data.low_stock.items.length === 0 && <p className="sub">Hozircha tugayotgan tovar yo'q.</p>}
              <ul className="list mini-list">
                {data.low_stock.items.map((i) => (
                  <li key={i.variant}>
                    <Link to={`/tovarlar/${i.product}`} className="product-cell" style={{ color: 'inherit', minWidth: 0 }}>
                      <div className="thumb" aria-hidden="true">{initials(i.name)}</div>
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
            </section>
            <section className="card" aria-labelledby="quick-h">
              <h2 id="quick-h">Tezkor amallar</h2>
              <div className="quick">
                <Link to="/savdo"><span className="ico"><Icon name="cart" /></span>Savdo qilish<small>Kassa</small></Link>
                <Link to="/kirim/yangi"><span className="ico"><Icon name="inbox" /></span>Kirim kiritish<small>Nakladnoy rasmidan ham (tez orada)</small></Link>
                <Link to="/tovarlar/yangi"><span className="ico"><Icon name="plus" /></span>Yangi tovar<small>Rang × o'lcham</small></Link>
                <Link to="/ombor"><span className="ico"><Icon name="transfer" /></span>Ko'chirish<small>Do'konlar orasida</small></Link>
              </div>
            </section>
            <section className="card" aria-labelledby="ops-h">
              <div className="card-head">
                <h2 id="ops-h">So'nggi operatsiyalar</h2>
              </div>
              {!moves.data && <p className="sub">Yuklanmoqda…</p>}
              <ul className="list mini-list">
                {moves.data?.results.map((m) => (
                  <li key={m.id}>
                    <div className="product-cell" style={{ minWidth: 0 }}>
                      <span className={`ico badge ${MOVE_ICON[m.kind].cls}`} style={{ width: 32, height: 32, padding: 0, justifyContent: 'center', flexShrink: 0 }} aria-hidden="true">
                        <Icon name={MOVE_ICON[m.kind].icon} size={15} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <b style={{ fontSize: 14 }}>{m.kind_label}</b> <span className="sub">· {m.variant_label}</span>
                        <div className="sub">{m.warehouse_name} · {date(m.created_at)}</div>
                      </div>
                    </div>
                    <span className={m.quantity > 0 ? 'qty-in' : 'qty-out'}>{m.quantity > 0 ? '+' : ''}{m.quantity}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="grid-main stagger">
            {owner && <section className="card" aria-labelledby="stale-h">
              <div className="card-head">
                <h2 id="stale-h">Astatka xavfidagi tovarlar</h2>
                <Link to="/astatka">Barchasini ko'rish ({data.stale.count}) →</Link>
              </div>
              <div className="table-wrap">
                <table className="compact">
                  <thead>
                    <tr>
                      <th scope="col">Tovar</th>
                      <th scope="col" className="num">Sotilmagan kun</th>
                      <th scope="col" className="num">Qoldiq</th>
                      <th scope="col" className="num">Qiymat</th>
                      <th scope="col">Holat</th>
                      <th scope="col">Tavsiya</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stale.top.map((s) => (
                      <tr key={s.product}>
                        <td>
                          <Link to={`/tovarlar/${s.product}`} className="product-cell" style={{ color: 'inherit' }}>
                            <div className="thumb" aria-hidden="true">{initials(s.name)}</div>
                            <div>
                              <b>{s.name}</b>
                              <div className="sub">{s.sku} · {s.season_label}</div>
                            </div>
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
            </section>}

            <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <section className="card" aria-labelledby="wh-h">
                <div className="card-head">
                  <h2 id="wh-h">Ombor holati</h2>
                  {owner && <Link to="/ombor">Ombor →</Link>}
                </div>
                <ul className="list">
                  {data.warehouses.map((w) => {
                    const max = Math.max(...data.warehouses.map((x) => x.units), 1)
                    return (
                      <li key={w.id} style={{ display: 'block' }}>
                        <div className="share-head"><b>{w.name}</b><b>{num(w.units)} dona</b></div>
                        <div className="meter" aria-hidden="true"><div style={{ width: `${(w.units / max) * 100}%` }} /></div>
                        <div className="sub" style={{ marginTop: 4 }}>{owner && `${som(w.value)} · `}{w.low} ta kam qolgan</div>
                      </li>
                    )
                  })}
                </ul>
              </section>
              <section className="card" aria-labelledby="season-h">
                <h2 id="season-h">Mavsumiy ogohlantirishlar</h2>
                <div className="season-box">
                  <span className="ico" aria-hidden="true"><Icon name={data.season.next === 'winter' ? 'snow' : 'sun'} /></span>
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
              </section>
            </div>
          </div>
        </>
      )}
    </>
  )
}
