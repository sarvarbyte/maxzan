export type Shop = { id: number; name: string; low_stock_threshold: number }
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

export type Dashboard = {
  product_count: number
  variant_count: number
  total_units: number
  stock_value_cost: number
  low_variants: number
  out_variants: number
}
