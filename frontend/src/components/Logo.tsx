import { useId } from 'react'

/**
 * Maxzan belgisi: izometrik yashil kub. Old (chap) tomonida "M", o'ng tomonida futbolka.
 * Ranglar: #2ECC8A → #087F5B gradient, soyalar #12372A.
 */
export function LogoMark({ size = 36, title }: { size?: number; title?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7FE7B8" />
          <stop offset="1" stopColor="#2ECC8A" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1FB079" />
          <stop offset="1" stopColor="#087F5B" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0B6B4D" />
          <stop offset="1" stopColor="#12372A" />
        </linearGradient>
      </defs>
      <path d="M32 5 57 19 32 33 7 19Z" fill={`url(#${id}t)`} />
      <path d="M7 19 32 33V59L7 45Z" fill={`url(#${id}l)`} />
      <path d="M32 33 57 19V45L32 59Z" fill={`url(#${id}r)`} />
      {/* M harfi (chap tomon tekisligida) */}
      <path d="M11.6 43 V26.2 L20 39.8 L28.4 35.3 V52.2" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round" />
      {/* futbolka (o'ng tomon tekisligida) */}
      <path
        transform="matrix(25 -14 0 26 32 33)"
        d="M.3.2.42.15Q.5.24.58.15L.7.2.84.35.73.43.68.38V.76H.32V.38L.27.43.16.35Z"
        fill="#fff"
        opacity="0.92"
      />
    </svg>
  )
}

export function Logo({ size = 36, light = false, slogan = false }: { size?: number; light?: boolean; slogan?: boolean }) {
  return (
    <span className={`logo ${light ? 'logo-light' : ''}`}>
      <LogoMark size={size} />
      <span className="logo-text">
        <span className="logo-word" style={{ fontSize: size * 0.62 }}>
          Ma<span className="logo-x">x</span>zan
        </span>
        {slogan && <span className="logo-slogan">Do'koningiz uchun aqlli yechim</span>}
      </span>
    </span>
  )
}
