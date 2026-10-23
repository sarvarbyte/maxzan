const nf = new Intl.NumberFormat('uz-UZ', { maximumFractionDigits: 0 })

/** 189000 -> "189 000 so'm" */
export function som(value: number | null | undefined): string {
  return `${nf.format(value ?? 0).replace(/[  ,]/g, ' ')} so'm`
}

export function num(value: number): string {
  return nf.format(value).replace(/[  ,]/g, ' ')
}

/** "+998901234567" -> "+998 90 123 45 67" */
export function phone(value: string): string {
  const m = value.match(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/)
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : value
}

export function date(value: string): string {
  return new Date(value).toLocaleString('uz-UZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function variantLabel(v: { color: string; size: string }): string {
  return [v.color, v.size].filter(Boolean).join(' · ') || 'Yagona variant'
}

export const SEASONS: { value: string; label: string }[] = [
  { value: 'all', label: 'Butun yil' },
  { value: 'winter', label: 'Qish' },
  { value: 'spring', label: 'Bahor' },
  { value: 'summer', label: 'Yoz' },
  { value: 'autumn', label: 'Kuz' },
]

export function variantState(qty: number, threshold: number): 'ok' | 'low' | 'out' {
  if (qty <= 0) return 'out'
  if (qty <= threshold) return 'low'
  return 'ok'
}

/** Variantlardan noyob ranglar va o'lchamlar ro'yxati (kiritilgan tartibda). */
export function axes(variants: { color: string; size: string }[]) {
  const colors: string[] = []
  const sizes: string[] = []
  for (const v of variants) {
    if (!colors.includes(v.color)) colors.push(v.color)
    if (!sizes.includes(v.size)) sizes.push(v.size)
  }
  return { colors, sizes }
}

export function initials(name: string): string {
  return name.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr']

/** "23-oktyabr, 2026" (brauzerlarda o'zbekcha oy nomlari yo'q bo'lgani uchun o'zimiz yozamiz). */
export function longDate(d: Date = new Date()): string {
  return `${d.getDate()}-${MONTHS[d.getMonth()]}, ${d.getFullYear()}`
}
