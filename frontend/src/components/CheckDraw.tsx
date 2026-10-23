/** Chizilib chiqadigan muvaffaqiyat belgisi. */
export function CheckDraw({ size = 64 }: { size?: number }) {
  return (
    <svg className="check-draw" width={size} height={size} viewBox="0 0 52 52" aria-hidden="true">
      <circle cx="26" cy="26" r="24" fill="#edf8f3" stroke="#087F5B" strokeWidth="2.5" />
      <path d="M15 27l7 7 15-16" fill="none" stroke="#087F5B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
