import { useId } from 'react'

/** Kichik trend chizig'i: chiziq chizilib chiqadi, ostidagi soha asta paydo bo'ladi. */
export function Sparkline({ values, color = '#2ECC8A', height = 36, label }: { values: number[]; color?: string; height?: number; label?: string }) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return null
  const w = 200
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - 3 - ((v - min) / (max - min || 1)) * (height - 6)])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" width="100%" height={height} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="spark-area" d={`${line} L${w} ${height} L0 ${height}Z`} fill={`url(#${id}g)`} />
      <path className="spark-path" d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pathLength={1000} />
    </svg>
  )
}
