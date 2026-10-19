import type { StockStatus } from '../types'

const MAP: Record<StockStatus, { cls: string; text: string; icon: string }> = {
  ok: { cls: 'badge-ok', text: 'Yetarli', icon: '✓' },
  low: { cls: 'badge-low', text: 'Kam qolgan', icon: '!' },
  out: { cls: 'badge-out', text: 'Tugagan', icon: '–' },
}

export function StatusBadge({ status }: { status: StockStatus }) {
  const s = MAP[status]
  return (
    <span className={`badge ${s.cls}`}>
      {s.icon} {s.text}
    </span>
  )
}
