import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'
import type { Warehouse } from './types'

/** Tepada tanlangan do'kon ("Barcha do'konlar" = null). Bosh sahifa, Tovarlar va Astatka shunga qarab hisoblanadi. */
type StoreState = {
  warehouses: Warehouse[]
  selected: number | null
  setSelected: (id: number | null) => void
  reload: () => void
  /** API so'roviga qo'shiladigan "warehouse=" parametri */
  param: string
}

const StoreContext = createContext<StoreState | null>(null)
const KEY = 'maxzan.warehouse'

export function StoreProvider({ children }: { children: ReactNode }) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [selected, setSelectedState] = useState<number | null>(() => {
    const v = localStorage.getItem(KEY)
    return v ? Number(v) : null
  })

  const reload = () => {
    api<Warehouse[]>('/warehouses/').then((list) => {
      setWarehouses(list)
      setSelectedState((cur) => (cur && !list.some((w) => w.id === cur) ? null : cur))
    })
  }
  useEffect(reload, [])

  const setSelected = (id: number | null) => {
    setSelectedState(id)
    if (id) localStorage.setItem(KEY, String(id))
    else localStorage.removeItem(KEY)
  }

  return (
    <StoreContext.Provider value={{ warehouses, selected, setSelected, reload, param: selected ? `warehouse=${selected}` : '' }}>
      {children}
    </StoreContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore StoreProvider ichida ishlatilishi kerak')
  return ctx
}
