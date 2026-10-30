export type SeasonKey = 'winter' | 'spring' | 'summer' | 'autumn'
export type Shop = {
  id: number
  name: string
  low_stock_threshold: number
  stale_medium_days: number
  stale_high_days: number
  season_months: Record<SeasonKey, number[]>
}
export type User = { id: number; phone: string; full_name: string; role: 'owner' | 'seller'; shop: Shop }

export type Warehouse = { id: number; name: string; address: string; is_default: boolean }
export type Category = { id: number; name: string }

export type Season = 'all' | 'winter' | 'spring' | 'summer' | 'autumn'
export type StockStatus = 'ok' | 'low' | 'out'

export type Variant = {
  id?: number
  color: string
  size: string
  barcode?: string
  sale_price?: number | null
  stock_total?: number
  stocks?: { warehouse: number; quantity: number }[]
}

export type Product = {
  id: number
  name: string
  sku: string
  category: number | null
  category_name: string | null
  season: Season
  season_label: string
  cost_price: number
  sale_price: number
  discount_percent: number
  final_price: number
  brand: string
  description: string
  is_active: boolean
  variants: Variant[]
  variant_count: number
  total_stock: number
  status: StockStatus
  created_at: string
}

export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] }

export type Movement = {
  id: number
  kind: 'receipt' | 'sale' | 'adjust' | 'transfer'
  kind_label: string
  variant: number
  variant_label: string
  warehouse: number
  warehouse_name: string
  quantity: number
  balance_after: number
  note: string
  created_at: string
}

export type Receipt = {
  id: number
  warehouse: number
  warehouse_name: string
  supplier: string
  note: string
  items: { variant: number; variant_label: string; quantity: number; unit_cost: number }[]
  total_quantity: number
  total_cost: number
  created_at: string
}

export type RiskLevel = 'high' | 'medium' | 'watch'

export type StaleItem = {
  product: number
  name: string
  sku: string
  category: string | null
  season: Season
  season_label: string
  season_state: 'all' | 'in' | 'upcoming' | 'past'
  quantity: number
  value: number
  days: number
  last_sale: string | null
  sold_30: number
  level: RiskLevel
  action: 'discount' | 'transfer' | 'promo' | null
  action_label: string
  discount: number
  current_discount: number
  expected_return: number
  reasons: string[]
}

export type SeriesPoint = { date: string; revenue: number; profit: number }

export type LowStockItem = { variant: number; product: number; name: string; variant_label: string; quantity: number; sold_30: number }

export type WarehouseStat = { id: number; name: string; is_default: boolean; units: number; value: number; low: number }

export type Totals = { revenue: number; profit: number; units: number; checks: number; avg_check: number; missing_cost: number }

export type Trend = { direction: 'up' | 'flat' | 'down'; pct: number }

export type PeriodCompare = {
  days: number
  previous_from: string
  previous_to: string
  previous: Totals
  partial: boolean
  change: { revenue: number | null; profit: number | null; units: number | null; checks: number | null; avg_check: number | null }
}

export type Dashboard = {
  today: Totals & { revenue_change: number | null }
  inventory: { units: number; value: number; models: number }
  stale: { count: number; value: number; watch: number; top: StaleItem[] }
  low_stock: { count: number; items: LowStockItem[] }
  attention: { kind: 'low' | 'stale' | 'credit'; text: string; link: string; action: string }[]
  credit: { customers: number; total: number }
  series: SeriesPoint[]
  series_compare: PeriodCompare
  series_trend: Trend
  warehouses: WarehouseStat[]
  season: { current: string; current_label: string; next: string; next_label: string; past_value: number; past_labels: string[] }
  missing_cost_products: number
  categories: { name: string; revenue: number }[]
}

export type StaleResponse = {
  summary: { count: number; value: number; past_season: number; watch: number }
  rules: { medium_days: number; high_days: number }
  items: StaleItem[]
}

export type Report = {
  from: string
  to: string
  totals: Totals
  compare: PeriodCompare
  trend: Trend
  series: SeriesPoint[]
  top: { product: number; name: string; sku: string; units: number; revenue: number }[]
  bottom: { product: number; name: string; sku: string; units: number; stock: number }[]
  categories: { name: string; revenue: number }[]
  payments: { payment: string; label: string; count: number }[]
}

export type Payment = 'cash' | 'card' | 'online' | 'credit'

export type Sale = {
  id: number
  warehouse: number
  warehouse_name: string
  payment: Payment
  payment_label: string
  discount: number
  customer_name: string
  items: { variant: number; variant_label: string; product: number; quantity: number; unit_price: number }[]
  subtotal: number
  total: number
  created_at: string
}

export type Transfer = {
  id: number
  source: number
  source_name: string
  target: number
  target_name: string
  note: string
  items: { variant: number; variant_label: string; quantity: number }[]
  total_quantity: number
  created_at: string
}

export type AdviceItem = { action: 'discount' | 'transfer' | 'promo' | 'hold' | 'return'; discount: number; target: string; text: string; provider: string; updated_at: string }
export type AdviceRun = { ok: boolean; provider: string; finished_at: string; summary: string } | null
export type AdviceResponse = { stale: Record<number, AdviceItem>; runs: { stale: AdviceRun; reorder: AdviceRun }; ai_enabled: boolean }

export type ReorderRow = {
  variant: number
  product: number
  name: string
  sku: string
  variant_label: string
  quantity: number
  sold_28: number
  per_day: number
  days_left: number
  order_qty: number
  cost: number
  urgent: boolean
}
export type ReorderResponse = { lead_days: number; cover_days: number; items: ReorderRow[]; summary: string; source: string }

export type ProviderStatus = { name: string; model: string; configured: boolean; cooling_down: boolean; last_ok: boolean | null; last_error: string | null; last_ms: number | null }

/** Do'kon mijozi. Backend: /api/customers/ */
export type Customer = {
  id: number
  name: string
  phone: string
  note: string
  created_at: string
  purchases: number
  spent: number
  last_purchase: string | null
  debt: number
}

/** Kassada tanlangan mijoz: mavjud kartochka (id) yoki yangi kiritilgan ism/telefon. */
export type PickedCustomer = { id: number | null; name: string; phone: string }
export const NO_CUSTOMER: PickedCustomer = { id: null, name: '', phone: '' }
