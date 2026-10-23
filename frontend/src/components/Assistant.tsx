import { Fragment, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { api } from '../api'
import { reducedMotion } from '../motion'
import { Icon } from './Icon'
import { LogoMark } from './Logo'

type Mode = 'closed' | 'float' | 'pinned' | 'full'
type Msg = { id: number; role: 'user' | 'assistant'; content: string; source?: string; ok?: boolean; at: number }
type AskResponse = { answer: string; source: string; ok: boolean; ms?: number }

const STORE_KEY = 'maxzan.assistant.v2'
const WELCOME: Msg = {
  id: 0,
  role: 'assistant',
  content: "Salom! Men Maxzan yordamchisiman. Savdo, astatka, buyurtma va tovarlaringiz bo'yicha savol bering. Javoblarim do'koningiz raqamlariga tayanadi.",
  at: 0,
}

/** Har bir oynaga mos tayyor savollar. */
const PAGE_SUGGESTIONS: Record<string, string[]> = {
  '/': ['Bugun savdo qanday?', 'Bugun nimaga e\'tibor beray?', 'Kechagiga nisbatan qanday?'],
  '/tovarlar': ['Qaysi tovarlar eng tez sotilyapti?', 'Qaysi tovar tugash arafasida?', 'Tannarxi kiritilmagan tovarlar bormi?'],
  '/astatka': ['Eng xavfli 3 tovar uchun nima qilay?', 'Qancha pul muzlab turibdi?', 'Qaysi yozgi tovarlarni chegirmaga qo\'yay?'],
  '/buyurtma': ['Birinchi navbatda nimani buyurtma qilay?', 'Buyurtmaga qancha pul kerak?', 'Qaysi o\'lchamlar tez tugayapti?'],
  '/ombor': ['Qaysi do\'konda tovar ko\'p turib qolgan?', 'Qaysi tovarni ko\'chirsam bo\'ladi?'],
  '/hisobotlar': ['Bu oy eng ko\'p foyda keltirgan tovarlar', 'Qaysi kategoriya yaxshi sotilyapti?', 'To\'lov turlari qanday taqsimlangan?'],
  '/kirim': ['Oxirgi kirimlar qanday?', 'Nimani buyurtma qilish kerak?'],
  '/sozlamalar': ['Astatka chegarasini qancha qilsam yaxshi?', 'Mavsumlar to\'g\'ri sozlanganmi?'],
}

function suggestionsFor(path: string) {
  const key = '/' + (path.split('/')[1] ?? '')
  return PAGE_SUGGESTIONS[key] ?? PAGE_SUGGESTIONS['/']
}

function load(): { mode: Mode; msgs: Msg[] } {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}')
    const msgs: Msg[] = Array.isArray(raw.msgs) && raw.msgs.length ? raw.msgs : [WELCOME]
    const mode: Mode = ['closed', 'float', 'pinned', 'full'].includes(raw.mode) ? raw.mode : 'closed'
    return { mode: mode === 'full' ? 'float' : mode, msgs }
  } catch {
    return { mode: 'closed', msgs: [WELCOME] }
  }
}

/** Javob matnini o'qishli qiladi: "- " bilan boshlangan qatorlar ro'yxatga aylanadi. */
function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = (key: number) => {
    if (list.length) blocks.push(<ul key={`l${key}`}>{list.map((li, i) => <li key={i}>{li}</li>)}</ul>)
    list = []
  }
  text.split('\n').forEach((line, i) => {
    const t = line.trim()
    if (/^([-•*]|\d+[.)])\s+/.test(t)) list.push(t.replace(/^([-•*]|\d+[.)])\s+/, ''))
    else {
      flush(i)
      if (t) blocks.push(<p key={i}>{t}</p>)
    }
  })
  flush(-1)
  return <>{blocks}</>
}

/** Yangi javobni so'zma-so'z yozib chiqaradi (harakat kamaytirilgan bo'lsa darhol). */
function Typewriter({ text, onDone }: { text: string; onDone: () => void }) {
  const words = text.split(/(\s+)/)
  const [n, setN] = useState(reducedMotion() ? words.length : 0)
  useEffect(() => {
    if (n >= words.length) {
      onDone()
      return
    }
    const t = setTimeout(() => setN((x) => Math.min(x + 3, words.length)), 28)
    return () => clearTimeout(t)
  }, [n, words.length, onDone])
  return <Rich text={words.slice(0, n).join('')} />
}

/** Xabar identifikatori va vaqti (komponentdan tashqarida: render paytida chaqirilmaydi). */
let seq = 0
const stamp = () => ({ id: Date.now() * 100 + (seq++ % 100), at: Date.now() })

const time = (at: number) => (at ? new Date(at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }) : '')

export function Assistant({ onPinnedChange }: { onPinnedChange?: (pinned: boolean) => void }) {
  const location = useLocation()
  const [mode, setMode] = useState<Mode>(() => load().mode)
  const [msgs, setMsgs] = useState<Msg[]>(() => load().msgs)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [typingId, setTypingId] = useState<number | null>(null)
  const [unread, setUnread] = useState(false)
  const [copied, setCopied] = useState<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fabRef = useRef<HTMLButtonElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const open = mode !== 'closed'

  // Holatni saqlaymiz: sahifa yangilansa ham suhbat va rejim qoladi.
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ mode, msgs: msgs.slice(-30) }))
    } catch {
      /* xotira yopiq bo'lsa ham ishlayveradi */
    }
  }, [mode, msgs])

  useEffect(() => {
    onPinnedChange?.(mode === 'pinned')
  }, [mode, onPinnedChange])

  const scrollDown = useCallback(() => {
    const el = listRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [])
  useEffect(scrollDown, [msgs, busy, mode, scrollDown])

  // Ctrl+J: ochish/yopish; Esc: suzuvchi yoki katta oynani yopish
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        setUnread(false)
        setMode((m) => (m === 'closed' ? 'float' : 'closed'))
      } else if (e.key === 'Escape' && (mode === 'float' || mode === 'full')) {
        setMode(mode === 'full' ? 'float' : 'closed')
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mode])

  useEffect(() => {
    if (open) {
      inputRef.current?.focus()
    } else {
      fabRef.current?.focus({ preventScroll: true })
    }
  }, [open])

  async function send(question: string, base: Msg[] = msgs) {
    const q = question.trim()
    if (!q || busy) return
    const history = base.filter((m) => m.id !== 0).slice(-6).map(({ role, content }) => ({ role, content }))
    const userMsg: Msg = { ...stamp(), role: 'user', content: q }
    setMsgs([...base, userMsg])
    setText('')
    setBusy(true)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const r = await api<AskResponse>('/advice/ask/', { method: 'POST', body: { question: q, history, page: location.pathname }, signal: ctrl.signal })
      const reply: Msg = { ...stamp(), role: 'assistant', content: r.answer, source: r.source, ok: r.ok }
      setMsgs((m) => [...m, reply])
      setTypingId(reply.id)
      if (mode === 'closed') setUnread(true)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setMsgs((m) => [...m, { ...stamp(), role: 'assistant', content: (e as Error).message, ok: false }])
      }
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  function stop() {
    abortRef.current?.abort()
    setMsgs((m) => [...m, { ...stamp(), role: 'assistant', content: "To'xtatildi.", ok: false }])
  }

  function retry() {
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user')
    if (!lastUser) return
    // Oxirgi savol va javobni olib tashlab, savolni qayta yuboramiz.
    const base = msgs.slice(0, msgs.findIndex((x) => x.id === lastUser.id))
    send(lastUser.content, base)
  }

  async function copy(m: Msg) {
    try {
      await navigator.clipboard.writeText(m.content)
      setCopied(m.id)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      /* clipboard ruxsati bo'lmasa jim */
    }
  }

  function newChat() {
    abortRef.current?.abort()
    setMsgs([WELCOME])
    setTypingId(null)
    inputRef.current?.focus()
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(text)
    }
  }

  const doneTyping = useCallback(() => setTypingId(null), [])

  if (!open)
    return (
      <button
        ref={fabRef}
        className="assistant-fab"
        onClick={() => {
          setUnread(false)
          setMode('float')
        }} aria-label="Yordamchini ochish (Ctrl+J)" title="Yordamchi (Ctrl+J)">
        <span className={`pulse ${unread ? 'unread' : ''}`} aria-hidden="true" />
        <Icon name="sparkle" size={18} />
        <span>Yordamchi</span>
      </button>
    )

  const lastBotId = [...msgs].reverse().find((m) => m.role === 'assistant' && m.id !== 0)?.id
  const suggestions = suggestionsFor(location.pathname)

  return (
    <>
      {mode === 'full' && <div className="assistant-backdrop" onClick={() => setMode('float')} aria-hidden="true" />}
      <section className={`assistant mode-${mode}`} role={mode === 'pinned' ? 'complementary' : 'dialog'} aria-label="Maxzan yordamchisi">
        <header>
          <span className="assistant-logo"><LogoMark size={28} /></span>
          <div className="assistant-title">
            <b>Maxzan yordamchisi</b>
            <small>{busy ? 'Javob tayyorlanmoqda…' : 'Do\'koningiz raqamlari bo\'yicha'}</small>
          </div>
          <div className="assistant-tools">
            <button onClick={newChat} aria-label="Yangi suhbat" title="Yangi suhbat"><Icon name="refresh" size={17} /></button>
            <button
              onClick={() => setMode(mode === 'pinned' ? 'float' : 'pinned')}
              aria-pressed={mode === 'pinned'}
              aria-label={mode === 'pinned' ? 'Biriktirishni olish' : 'Yon tomonga biriktirish'}
              title={mode === 'pinned' ? 'Biriktirishni olish' : 'Yon tomonga biriktirish'}
              className={mode === 'pinned' ? 'on' : ''}
            >
              <Icon name="pin" size={17} />
            </button>
            <button
              onClick={() => setMode(mode === 'full' ? 'float' : 'full')}
              aria-label={mode === 'full' ? 'Kichraytirish' : 'Kattalashtirish'}
              title={mode === 'full' ? 'Kichraytirish' : 'Kattalashtirish'}
            >
              <Icon name={mode === 'full' ? 'shrink' : 'expand'} size={17} />
            </button>
            <button onClick={() => setMode('closed')} aria-label="Yopish" title="Yopish (Ctrl+J)"><Icon name="x" size={18} /></button>
          </div>
        </header>

        <div className="msgs" ref={listRef} aria-live="polite">
          {msgs.map((m) => (
            <Fragment key={m.id}>
              <div className={`msg ${m.role === 'user' ? 'user' : 'bot'} ${m.ok === false ? 'warn' : ''}`}>
                {m.role === 'assistant' && m.id === typingId ? <Typewriter text={m.content} onDone={doneTyping} /> : <Rich text={m.content} />}
                {m.role === 'assistant' && m.id !== 0 && m.id !== typingId && (
                  <div className="msg-actions">
                    <span>{time(m.at)}{m.source && m.source !== 'none' ? ` · ${m.source}` : ''}</span>
                    <button onClick={() => copy(m)} aria-label="Javobdan nusxa olish">
                      <Icon name={copied === m.id ? 'check' : 'copy'} size={14} /> {copied === m.id ? 'Olindi' : 'Nusxa'}
                    </button>
                    {m.id === lastBotId && !busy && (
                      <button onClick={retry} aria-label="Qayta so'rash"><Icon name="refresh" size={14} /> Qayta</button>
                    )}
                  </div>
                )}
              </div>
            </Fragment>
          ))}
          {busy && (
            <div className="msg bot" aria-label="Javob yozilmoqda">
              <span className="typing" aria-hidden="true"><i /><i /><i /></span>
            </div>
          )}
        </div>

        {!busy && (
          <div className="suggest" role="group" aria-label="Tayyor savollar">
            {suggestions.map((s) => (
              <button key={s} onClick={() => send(s)}><Icon name="sparkle" size={13} /> {s}</button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
          }}
        >
          <textarea
            ref={inputRef}
            className="input"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Savol yozing…"
            title="Enter: yuborish, Shift+Enter: yangi qator"
            aria-label="Savol"
            maxLength={500}
          />
          {busy ? (
            <button type="button" className="btn" onClick={stop} aria-label="To'xtatish" title="To'xtatish"><Icon name="stop" size={16} /></button>
          ) : (
            <button className="btn btn-primary" disabled={!text.trim()} aria-label="Yuborish"><Icon name="arrowUp" size={18} /></button>
          )}
        </form>
      </section>
    </>
  )
}
