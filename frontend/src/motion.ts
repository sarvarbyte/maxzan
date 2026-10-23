/** Foydalanuvchi tizimda "harakatni kamaytirish"ni yoqganmi. */
export const reducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
