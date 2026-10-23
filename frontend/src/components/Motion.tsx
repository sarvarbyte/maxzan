import { useEffect, useRef, useState } from 'react'

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Raqamni 0 dan qiymatgacha silliq sanaydi (harakat kamaytirilgan bo'lsa darhol ko'rsatadi). */
export function CountUp({ value, format = (n) => String(n), duration = 900 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(reducedMotion() ? value : 0)
  const from = useRef(0)

  useEffect(() => {
    if (reducedMotion()) {
      setShown(value)
      return
    }
    const start = performance.now()
    const begin = from.current
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min((t - start) / duration, 1)
      const eased = 1 - Math.pow(1 - k, 3)
      setShown(Math.round(begin + (value - begin) * eased))
      if (k < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  // Ekran o'quvchilari uchun yakuniy qiymat darhol beriladi.
  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}

export function Skeleton({ height = 14, width = '100%', className = '' }: { height?: number; width?: number | string; className?: string }) {
  return <div className={`skeleton ${className}`} style={{ height, width }} aria-hidden="true" />
}

/** Sahifa yuklanayotganda kartalar o'rnida ko'rinadigan "skelet". */
export function PageSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div role="status" aria-label="Yuklanmoqda">
      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        {Array.from({ length: cards }, (_, i) => <Skeleton key={i} className="skeleton-card" height={128} />)}
      </div>
      <div className="grid-main">
        <Skeleton className="skeleton-card" height={300} />
        <Skeleton className="skeleton-card" height={300} />
      </div>
    </div>
  )
}
