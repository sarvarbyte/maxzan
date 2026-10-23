import { som } from '../format'
import type { SeriesPoint, Trend } from '../types'

const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.0', '')} mln` : `${Math.round(n / 1000)} ming`)
const dayLabel = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`

/** O'tgan davrga nisbatan o'zgarish chipi: yashil ▲ o'sish, qizil ▼ kamayish. */
export function ChangeChip({ label, value, partial = false }: { label: string; value: number | null | undefined; partial?: boolean }) {
  if (value === null || value === undefined) return <span className="trend neutral">{label ? `${label}: ` : ''}solishtirib bo'lmaydi</span>
  if (partial)
    return (
      <span className="trend neutral" title="Oldingi davrning bir qismida hali savdo bo'lmagan, shuning uchun foiz haqiqiydan katta chiqadi">
        {label} ~{value > 0 ? '+' : ''}{value}% <span aria-hidden="true">ⓘ</span>
        <span className="sr-only">solishtirish to'liq emas</span>
      </span>
    )
  const cls = value > 0 ? '' : value < 0 ? 'down' : 'neutral'
  return (
    <span className={`trend ${cls}`} title={`${label} oldingi davrga nisbatan ${value >= 0 ? "o'sdi" : 'kamaydi'}`}>
      {label} {value > 0 ? '▲' : value < 0 ? '▼' : '■'} {Math.abs(value)}%
      <span className="sr-only">{value >= 0 ? "o'sish" : 'kamayish'}</span>
    </span>
  )
}

/** Tushum (to'q yashil) va foyda (och yashil) yonma-yon ustunlar + 3 kunlik o'rtacha trend chizig'i. */
const TREND_TEXT = { up: "o'smoqda", flat: 'barqaror', down: 'pasaymoqda' }
const TREND_COLOR = { up: '#0b8a5f', flat: '#56655e', down: '#b45309' }

export function RevenueChart({ data, height = 180, trend }: { data: SeriesPoint[]; height?: number; trend?: Trend }) {
  const max = Math.max(1, ...data.map((d) => d.revenue))
  const every = Math.ceil(data.length / 10)
  // Uzun davrda 7 kunlik, qisqasida 3 kunlik sirg'aluvchi o'rtacha: tasodifiy kunlar chiziqni buzmaydi
  const win = data.length > 30 ? 7 : 3
  const avg = data.map((_, i) => {
    const slice = data.slice(Math.max(0, i - win + 1), i + 1)
    return slice.reduce((s, d) => s + d.revenue, 0) / slice.length
  })
  const n = data.length
  const trendPoints = avg.map((v, i) => `${((i + 0.5) / n) * 100},${100 - (v / max) * 100}`).join(' ')
  const direction = trend?.direction ?? 'flat'
  return (
    <div>
      <div className="legend">
        <span><i style={{ background: 'var(--green-dark)' }} /> Tushum</span>
        <span><i style={{ background: '#7cc4a6' }} /> Foyda</span>
        {n >= 3 && (
          <span title={`Chiziq: ${win} kunlik o'rtacha. Yo'nalish butun davr bo'yicha hisoblangan.`}>
            <i className="trend-key" style={{ borderTopColor: TREND_COLOR[direction] }} />{' '} Trend: <b style={{ color: TREND_COLOR[direction] }}>{TREND_TEXT[direction]}</b>
            {trend && trend.direction !== 'flat' ? ` (${trend.pct > 0 ? '+' : ''}${trend.pct}%)` : ''}
          </span>
        )}
      </div>
      <div className="bars-wrap" style={{ height }}>
        {n >= 3 && (
          <svg className="trend-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {/* Oq "halo" chiziq: to'q ustunlar ustida ham aniq ko'rinadi */}
            <polyline points={trendPoints} fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="trend-path" />
            <polyline points={trendPoints} fill="none" stroke={TREND_COLOR[direction]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="trend-path" />
          </svg>
        )}
        {n >= 3 && (
          <div className="trend-dots" aria-hidden="true">
            {avg.map((v, i) => (
              <span
                key={i}
                style={{ left: `${((i + 0.5) / n) * 100}%`, top: `${100 - (v / max) * 100}%`, background: TREND_COLOR[direction] }}
                title={`${dayLabel(data[i].date)}: ${win} kunlik o'rtacha ${som(Math.round(v))}`}
              />
            ))}
          </div>
        )}
      <div className="bars" style={{ height }} role="img" aria-label={`Kunlik tushum va foyda grafigi, ${data.length} kun. Eng yuqori tushum ${som(max)}.`}>
        {data.map((d, i) => (
          <div key={d.date} className="bar-group" style={{ ['--i' as string]: i }} title={`${dayLabel(d.date)}: tushum ${som(d.revenue)}, foyda ${som(d.profit)}`}>
            <div className="bar-pair">
              <div className="bar" style={{ height: `${(d.revenue / max) * 100}%`, background: 'var(--green-dark)' }} />
              <div className="bar" style={{ height: `${(Math.max(d.profit, 0) / max) * 100}%`, background: '#7cc4a6' }} />
            </div>
            <span className="tip" aria-hidden="true">{dayLabel(d.date)} · tushum {short(d.revenue)} · foyda {short(d.profit)}</span>
            <span className="bar-label">{i % every === 0 || i === data.length - 1 ? dayLabel(d.date) : ''}</span>
          </div>
        ))}
      </div>
      </div>
      <div className="sub" style={{ textAlign: 'right', marginTop: 4 }}>eng yuqori kun: {short(max)} so'm</div>
    </div>
  )
}

/** Oddiy bir rangli ustunlar (masalan, kunlik sotilgan dona). */
export function UnitsChart({ data, height = 110 }: { data: { date: string; units: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.units))
  return (
    <div className="bars" style={{ height, gap: 2 }} role="img" aria-label={`Kunlik sotuv: jami ${data.reduce((s, d) => s + d.units, 0)} dona`}>
      {data.map((d, i) => (
        <div key={d.date} className="bar-group" style={{ ['--i' as string]: i }} title={`${dayLabel(d.date)}: ${d.units} dona`}>
          <div className="bar-pair">
            <div className="bar" style={{ height: `${(d.units / max) * 100}%`, background: 'var(--green)', minHeight: d.units ? 3 : 0 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Gorizontal ulush chiziqlari (kategoriyalar, to'lov turlari). */
export function ShareBars({ rows }: { rows: { label: string; value: number; display: string }[] }) {
  const total = rows.reduce((s, r) => s + r.value, 0) || 1
  return (
    <ul className="list share">
      {rows.map((r) => (
        <li key={r.label}>
          <div style={{ flex: 1 }}>
            <div className="share-head">
              <span>{r.label}</span>
              <b>{r.display}</b>
            </div>
            <div className="meter"><div style={{ width: `${(r.value / total) * 100}%` }} /></div>
          </div>
          <span className="sub" style={{ width: 40, textAlign: 'right' }}>{Math.round((r.value / total) * 100)}%</span>
        </li>
      ))}
    </ul>
  )
}
