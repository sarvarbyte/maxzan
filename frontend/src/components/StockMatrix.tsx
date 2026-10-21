import { axes, variantState } from '../format'
import type { Variant } from '../types'

/** Rang × o'lcham jadvali, katakda qoldiq. */
export function StockMatrix({ variants, threshold, warehouse, onCell }: { variants: Variant[]; threshold: number; warehouse?: number; onCell?: (v: Variant, qty: number) => void }) {
  const { colors, sizes } = axes(variants)
  const find = (c: string, s: string) => variants.find((v) => v.color === c && v.size === s)
  const qtyOf = (v: Variant) =>
    warehouse ? (v.stocks?.find((s) => s.warehouse === warehouse)?.quantity ?? 0) : (v.stock_total ?? 0)

  return (
    <div className="matrix-wrap">
      <table className="matrix">
        <thead>
          <tr>
            <th />
            {sizes.map((s) => (
              <th key={s}>{s || '—'}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {colors.map((c) => (
            <tr key={c}>
              <th className="row-head">{c || '—'}</th>
              {sizes.map((s) => {
                const v = find(c, s)
                if (!v) return <td key={s}><div className="cell none">×</div></td>
                const qty = qtyOf(v)
                const state = variantState(qty, threshold)
                return (
                  <td key={s}>
                    <div
                      className={`cell ${state}`}
                      title={`${c} · ${s}: ${qty} dona${onCell ? ' (bosib to\'g\'rilash)' : ''}`}
                      style={onCell ? { cursor: 'pointer' } : undefined}
                      onClick={onCell ? () => onCell(v, qty) : undefined}
                    >
                      <span>
                        {qty === 0 ? '—' : qty}
                        {state === 'low' && <small>kam</small>}
                      </span>
                    </div>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
