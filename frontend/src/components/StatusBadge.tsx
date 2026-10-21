import type { RiskLevel, StockStatus } from '../types'
import { Icon } from './Icon'

const STOCK: Record<StockStatus, { cls: string; text: string; icon: string }> = {
  ok: { cls: 'badge-ok', text: 'Yetarli', icon: 'check' },
  low: { cls: 'badge-low', text: 'Kam qolgan', icon: 'clock' },
  out: { cls: 'badge-out', text: 'Tugagan', icon: 'minus' },
}

export function StatusBadge({ status }: { status: StockStatus }) {
  const s = STOCK[status]
  return (
    <span className={`badge ${s.cls}`}>
      <Icon name={s.icon} size={13} /> {s.text}
    </span>
  )
}

const RISK: Record<RiskLevel, { cls: string; text: string; icon: string }> = {
  high: { cls: 'badge-danger', text: 'Yuqori xavf', icon: 'alert' },
  medium: { cls: 'badge-low', text: "O'rtacha", icon: 'clock' },
  watch: { cls: 'badge-out', text: 'Kuzatish', icon: 'info' },
}

export function RiskBadge({ level }: { level: RiskLevel }) {
  const r = RISK[level]
  return (
    <span className={`badge ${r.cls}`}>
      <Icon name={r.icon} size={13} /> {r.text}
    </span>
  )
}
