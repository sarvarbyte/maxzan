// Production'da backend alohida domenda (VITE_API_URL=https://maxzan-api.onrender.com).
// Berilmasa nisbiy /api — dev'da Vite proxy orqali.
const API = `${(import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')}/api`

const ACCESS = 'maxzan.access'
const REFRESH = 'maxzan.refresh'

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS)
  },
  get refresh() {
    return localStorage.getItem(REFRESH)
  },
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS, access)
    if (refresh) localStorage.setItem(REFRESH, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS)
    localStorage.removeItem(REFRESH)
  },
}

export class ApiError extends Error {
  status: number
  data: unknown
  constructor(status: number, data: unknown) {
    super(status === 404 ? "Ma'lumot topilmadi." : status >= 500 ? `Serverda xatolik (${status}). Birozdan keyin qayta urinib ko'ring.` : firstMessage(data) ?? `Xatolik (${status})`)
    this.status = status
    this.data = data
  }
}

/** DRF xato javobidan birinchi tushunarli matnni chiqaradi. */
function firstMessage(data: unknown): string | null {
  if (!data) return null
  if (typeof data === 'string') return data
  if (Array.isArray(data)) return data.length ? firstMessage(data[0]) : null
  if (typeof data === 'object') {
    const obj = data as Record<string, unknown>
    if (obj.detail) return firstMessage(obj.detail)
    for (const value of Object.values(obj)) {
      const msg = firstMessage(value)
      if (msg) return msg
    }
  }
  return null
}

let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

async function refreshAccess(): Promise<boolean> {
  const refresh = tokens.refresh
  if (!refresh) return false
  const res = await fetch(`${API}/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  })
  if (!res.ok) return false
  const data = await res.json()
  tokens.set(data.access, data.refresh)
  return true
}

/** Fayl yuklab olish (masalan, PDF): token bilan so'rov, javob Blob. */
export async function apiBlob(path: string, retry = true): Promise<Blob> {
  const res = await fetch(`${API}${path}`, { headers: tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {} })
  if (res.status === 401 && retry && (await refreshAccess())) return apiBlob(path, false)
  if (!res.ok) {
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text()
    throw new ApiError(res.status, data)
  }
  return res.blob()
}

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
  retry = true,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (tokens.access) headers.Authorization = `Bearer ${tokens.access}`

  const res = await fetch(`${API}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  })

  if (res.status === 401 && retry && tokens.refresh) {
    if (await refreshAccess()) return api<T>(path, options, false)
    tokens.clear()
    onUnauthorized()
  }
  if (res.status === 204) return undefined as T
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text()
  if (!res.ok) throw new ApiError(res.status, data)
  return data as T
}
