import { useEffect, useState } from 'react'

const COLORS = ['#087F5B', '#2ECC8A', '#12372A', '#7FE7B8', '#D97706', '#5f6f68']

/** Ulush grafigi (masalan, kategoriyalar bo'yicha tushum). */
export function Donut({ rows, format, title }: { rows: { label: string; value: number }[]; format: (n: number) => string; title: string }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(raf)
  }, [])
  const total = rows.reduce((s, r) => s + r.value, 0)
  const R = 54
  const C = 2 * Math.PI * R
  return (
    <div className="donut-wrap">
      <svg width="148" height="148" viewBox="0 0 148 148" role="img" aria-label={`${title}: ${rows.map((r) => `${r.label} ${Math.round((r.value / (total || 1)) * 100)}%`).join(', ')}`}>
        <circle cx="74" cy="74" r={R} fill="none" stroke="var(--grey-soft)" strokeWidth="18" />
        {rows.map((r, i) => {
          const len = total ? (r.value / total) * C : 0
          const offset = rows.slice(0, i).reduce((s, x) => s + (total ? (x.value / total) * C : 0), 0)
          const seg = (
            <circle
              key={r.label}
              className="donut-seg"
              cx="74"
              cy="74"
              r={R}
              fill="none"
              stroke={COLORS[i % COLORS.length]}
              strokeWidth="18"
              strokeDasharray={`${ready ? Math.max(len - 2, 0) : 0} ${C}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 74 74)"
              style={{ transitionDelay: `${i * 0.15}s` }}
            />
          )
          return seg
        })}
        <text x="74" y="70" textAnchor="middle" fontSize="12" fill="var(--muted)">Jami</text>
        <text x="74" y="88" textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--text)">{format(total)}</text>
      </svg>
      <ul className="donut-legend">
        {rows.map((r, i) => (
          <li key={r.label}>
            <i style={{ background: COLORS[i % COLORS.length] }} />
            <span>{r.label}</span>
            <b>{total ? Math.round((r.value / total) * 100) : 0}%</b>
          </li>
        ))}
      </ul>
    </div>
  )
}
