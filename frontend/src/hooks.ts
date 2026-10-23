import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

type State<T> = { path: string | null; data: T | null; error: string | null }

/**
 * GET so'rovini yuklaydi; `path` o'zgarsa qayta yuklaydi.
 * Yangi so'rov paytida eski ma'lumot ko'rinib turadi (ekran "sakramaydi").
 */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ path: null, data: null, error: null })
  const [reloading, setReloading] = useState(false)

  const fetchInto = useCallback(
    (p: string) =>
      api<T>(p).then(
        (data) => setState({ path: p, data, error: null }),
        (e) => setState((s) => ({ path: p, data: s.data, error: (e as Error).message })),
      ),
    [],
  )

  useEffect(() => {
    if (path) fetchInto(path)
  }, [path, fetchInto])

  const reload = useCallback(async () => {
    if (!path) return
    setReloading(true)
    await fetchInto(path)
    setReloading(false)
  }, [path, fetchInto])

  const setData = useCallback((data: T) => setState((s) => ({ ...s, data })), [])

  return {
    data: state.data,
    error: state.path === path ? state.error : null,
    loading: Boolean(path) && (state.path !== path || reloading),
    reload,
    setData,
  }
}
