import { useState, type KeyboardEvent } from 'react'

type Props = {
  values: string[]
  onChange: (values: string[]) => void
  placeholder: string
  suggestions?: string[]
}

/** Ranglar yoki o'lchamlar ro'yxati: yozib Enter bosiladi yoki tayyor tugmadan tanlanadi. */
export function ChipsInput({ values, onChange, placeholder, suggestions = [] }: Props) {
  const [text, setText] = useState('')

  function add(raw: string) {
    const items = raw.split(',').map((s) => s.trim()).filter(Boolean)
    const next = [...values]
    for (const item of items) {
      if (!next.some((v) => v.toLowerCase() === item.toLowerCase())) next.push(item)
    }
    onChange(next)
    setText('')
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (text.trim()) add(text)
    } else if (e.key === 'Backspace' && !text && values.length) {
      onChange(values.slice(0, -1))
    }
  }

  const unused = suggestions.filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()))

  return (
    <div>
      <div className="chips">
        {values.map((v) => (
          <span key={v} className="chip">
            {v}
            <button type="button" aria-label={`${v} ni olib tashlash`} onClick={() => onChange(values.filter((x) => x !== v))}>×</button>
          </span>
        ))}
      </div>
      <div className="chip-add">
        <input className="input" value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onBlur={() => text.trim() && add(text)} />
        <button type="button" className="btn btn-sm" onClick={() => text.trim() && add(text)}>Qo'shish</button>
      </div>
      {unused.length > 0 && (
        <div className="chips" style={{ marginTop: 8 }}>
          {unused.map((s) => (
            <button type="button" key={s} className="chip" style={{ border: 0, cursor: 'pointer' }} onClick={() => add(s)}>+ {s}</button>
          ))}
        </div>
      )}
    </div>
  )
}
