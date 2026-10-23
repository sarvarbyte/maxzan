import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { Icon } from './Icon'
import { LogoMark } from './Logo'

type Msg = { role: 'user' | 'assistant'; content: string; source?: string; ok?: boolean }
type AskResponse = { answer: string; source: string; ok: boolean; ms?: number }

const SUGGESTIONS = [
  'Bugun savdo qanday?',
  'Qaysi tovarni chegirmaga qo\'yay?',
  'Nimani buyurtma qilishim kerak?',
  'Bu oy eng ko\'p sotilgan 5 tovar',
]

/** Do'kon ma'lumotlari bo'yicha oddiy tilda savol-javob. Javoblar faqat bazadagi raqamlarga tayanadi. */
export function Assistant() {
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: 'assistant', content: "Salom! Men Maxzan yordamchisiman. Do'koningiz bo'yicha savol bering: savdo, astatka, buyurtma, eng yaxshi tovarlar." },
  ])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const fabRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [msgs, busy])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  function close() {
    setOpen(false)
    requestAnimationFrame(() => fabRef.current?.focus())
  }

  async function send(question: string) {
    const q = question.trim()
    if (!q || busy) return
    const history = msgs.slice(1).map(({ role, content }) => ({ role, content }))
    setMsgs((m) => [...m, { role: 'user', content: q }])
    setText('')
    setBusy(true)
    try {
      const r = await api<AskResponse>('/advice/ask/', { method: 'POST', body: { question: q, history } })
      setMsgs((m) => [...m, { role: 'assistant', content: r.answer, source: r.source, ok: r.ok }])
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', content: (e as Error).message, ok: false }])
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    send(text)
  }

  if (!open)
    return (
      <button ref={fabRef} className="assistant-fab" onClick={() => setOpen(true)} aria-label="Yordamchini ochish">
        <span className="pulse" aria-hidden="true" />
        <span>Yordamchi</span>
      </button>
    )

  return (
    <section className="assistant" role="dialog" aria-label="Maxzan yordamchisi">
      <header>
        <LogoMark size={30} />
        <div>
          <b>Maxzan yordamchisi</b>
          <small>Do'koningiz raqamlari bo'yicha javob beradi</small>
        </div>
        <button onClick={close} aria-label="Yopish"><Icon name="x" size={18} /></button>
      </header>
      <div className="msgs" ref={listRef} aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role === 'user' ? 'user' : 'bot'} ${m.ok === false ? 'warn' : ''}`}>
            {m.content}
            {m.role === 'assistant' && m.source && m.source !== 'none' && <small>manba: do'kon ma'lumotlari · {m.source}</small>}
          </div>
        ))}
        {busy && (
          <div className="msg bot" aria-label="Javob yozilmoqda">
            <span className="typing" aria-hidden="true"><i /><i /><i /></span>
          </div>
        )}
      </div>
      {msgs.length <= 2 && (
        <div className="suggest" role="group" aria-label="Namuna savollar">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => send(s)} disabled={busy}>{s}</button>
          ))}
        </div>
      )}
      <form onSubmit={submit}>
        <input
          ref={inputRef}
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Savolingizni yozing…"
          aria-label="Savol"
          maxLength={500}
        />
        <button className="btn btn-primary" disabled={busy || !text.trim()} aria-label="Yuborish">
          <Icon name="arrowUp" size={18} />
        </button>
      </form>
    </section>
  )
}
