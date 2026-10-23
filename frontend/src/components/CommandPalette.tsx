import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { Page, Product } from '../types'
import { Icon } from './Icon'
import { Modal } from './Modal'

type Item = { key: string; label: string; hint?: string; icon: string; to: string; group: string }

const PAGES: Item[] = [
  { key: 'p-home', label: 'Bosh sahifa', icon: 'home', to: '/', group: 'Sahifalar' },
  { key: 'p-sale', label: 'Savdo (kassa)', icon: 'cart', to: '/savdo', group: 'Sahifalar' },
  { key: 'p-products', label: 'Tovarlar', icon: 'box', to: '/tovarlar', group: 'Sahifalar' },
  { key: 'p-new', label: 'Yangi tovar qo\'shish', icon: 'plus', to: '/tovarlar/yangi', group: 'Amallar' },
  { key: 'p-receipt', label: 'Yangi kirim', icon: 'inbox', to: '/kirim/yangi', group: 'Amallar' },
  { key: 'p-stale', label: 'Astatka', icon: 'clock', to: '/astatka', group: 'Sahifalar' },
  { key: 'p-reorder', label: 'Buyurtma rejasi', icon: 'zap', to: '/buyurtma', group: 'Sahifalar' },
  { key: 'p-wh', label: 'Ombor va ko\'chirish', icon: 'store', to: '/ombor', group: 'Sahifalar' },
  { key: 'p-reports', label: 'Hisobotlar', icon: 'chart', to: '/hisobotlar', group: 'Sahifalar' },
  { key: 'p-settings', label: 'Sozlamalar', icon: 'settings', to: '/sozlamalar', group: 'Sahifalar' },
]

/** Ctrl+K: sahifalar va tovarlar bo'yicha tezkor qidiruv. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (q.trim().length < 2) return
    const t = setTimeout(() => {
      api<Page<Product>>(`/products/?search=${encodeURIComponent(q)}&page_size=6`).then((r) => setProducts(r.results), () => {})
    }, 200)
    return () => clearTimeout(t)
  }, [q])

  const needle = q.trim().toLowerCase()
  const items: Item[] = [
    ...PAGES.filter((p) => !needle || p.label.toLowerCase().includes(needle)),
    ...(needle.length >= 2 ? products : []).map((p) => ({
      key: `t-${p.id}`,
      label: p.name,
      hint: `${p.sku} · ${p.total_stock} dona`,
      icon: 'tag',
      to: `/tovarlar/${p.id}`,
      group: 'Tovarlar',
    })),
  ]
  const current = Math.min(active, Math.max(items.length - 1, 0))

  function go(item?: Item) {
    if (!item) return
    onClose()
    navigate(item.to)
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((current + 1) % Math.max(items.length, 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((current - 1 + items.length) % Math.max(items.length, 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(items[current])
    }
  }

  let lastGroup = ''
  return (
    <Modal title="Qidiruv" onClose={onClose} className="palette">
      <div className="palette-input">
        <Icon name="search" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={items[current] ? `pal-${items[current].key}` : undefined}
          aria-label="Sahifa yoki tovar qidirish"
          placeholder="Sahifa yoki tovar nomi, artikul…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKey}
        />
        <kbd style={{ font: '600 12px/1 inherit', background: 'var(--grey-soft)', borderRadius: 6, padding: '5px 7px' }}>Esc</kbd>
      </div>
      <ul id="palette-list" role="listbox" aria-label="Natijalar">
        {items.length === 0 && <li className="group">Hech narsa topilmadi</li>}
        {items.map((item, i) => {
          const header = item.group !== lastGroup ? item.group : null
          lastGroup = item.group
          return (
            <li key={item.key} role="presentation">
              {header && <div className="group" role="presentation">{header}</div>}
              <button
                id={`pal-${item.key}`}
                role="option"
                aria-selected={i === current}
                tabIndex={-1}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(item)}
              >
                <Icon name={item.icon} size={18} />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.hint && <span className="sub">{item.hint}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
