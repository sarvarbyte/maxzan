import { som } from '../format'
import type { SeriesPoint } from '../types'

const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.0', '')} mln` : `${Math.round(n / 1000)} ming`)
const dayLabel = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`

/** Tushum (to'q yashil) va foyda (och yashil) yonma-yon ustunlar. */
export function RevenueChart({ data, height = 180 }: { data: SeriesPoint[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.revenue))
  const every = Math.ceil(data.length / 10)
  return (
    <div>
      <div className="legend">
        <span><i style={{ background: 'var(--green-dark)' }} /> Tushum</span>
        <span><i style={{ background: '#7cc4a6' }} /> Foyda</span>
      </div>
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
