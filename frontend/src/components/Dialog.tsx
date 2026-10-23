import { createContext, useCallback, useContext, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Icon } from './Icon'
import { Modal } from './Modal'

type ConfirmOpts = { title: string; text?: string; ok?: string; danger?: boolean }
type PromptOpts = { title: string; label: string; value?: string; hint?: string; ok?: string; numeric?: boolean; suffix?: string }
type State =
  | ({ kind: 'confirm' } & ConfirmOpts)
  | ({ kind: 'prompt' } & PromptOpts)
  | null

type Api = { confirm: (o: ConfirmOpts) => Promise<boolean>; prompt: (o: PromptOpts) => Promise<string | null> }
const DialogContext = createContext<Api | null>(null)

/** Brauzerning oddiy confirm/prompt oynalari o'rniga ilova uslubidagi, qulay (a11y) oynalar. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(null)
  const [value, setValue] = useState('')
  const resolver = useRef<(v: boolean | string | null) => void>(() => {})

  const close = useCallback((result: boolean | string | null) => {
    resolver.current(result)
    setState(null)
  }, [])

  const confirm = useCallback(
    (o: ConfirmOpts) =>
      new Promise<boolean>((resolve) => {
        resolver.current = (v) => resolve(v === true)
        setState({ kind: 'confirm', ...o })
      }),
    [],
  )
  const prompt = useCallback(
    (o: PromptOpts) =>
      new Promise<string | null>((resolve) => {
        resolver.current = (v) => resolve(typeof v === 'string' ? v : null)
        setValue(o.value ?? '')
        setState({ kind: 'prompt', ...o })
      }),
    [],
  )

  function submit(e: FormEvent) {
    e.preventDefault()
    if (state?.kind === 'prompt') close(value.trim())
    else close(true)
  }

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}
      {state && (
        <Modal onClose={() => close(state.kind === 'confirm' ? false : null)} labelledBy="dlg-h">
          <form onSubmit={submit}>
            <div className="dialog-head">
              <span className={`dialog-ico ${state.kind === 'confirm' && state.danger ? 'danger' : ''}`} aria-hidden="true">
                <Icon name={state.kind === 'confirm' && state.danger ? 'alert' : state.kind === 'prompt' ? 'tag' : 'info'} />
              </span>
              <h3 id="dlg-h">{state.title}</h3>
            </div>
            {state.kind === 'confirm' && state.text && <p className="sub" style={{ margin: '8px 0 0' }}>{state.text}</p>}
            {state.kind === 'prompt' && (
              <div className="field" style={{ marginTop: 14 }}>
                <label htmlFor="dlg-input">{state.label}</label>
                <div className="input-suffix">
                  <input
                    id="dlg-input"
                    className="input"
                    value={value}
                    inputMode={state.numeric ? 'numeric' : undefined}
                    onChange={(e) => setValue(state.numeric ? e.target.value.replace(/\D/g, '') : e.target.value)}
                    aria-describedby={state.hint ? 'dlg-hint' : undefined}
                    required
                  />
                  {state.suffix && <span aria-hidden="true">{state.suffix}</span>}
                </div>
                {state.hint && <span id="dlg-hint" className="hint">{state.hint}</span>}
              </div>
            )}
            <div className="actions" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
              <button type="button" className="btn" onClick={() => close(state.kind === 'confirm' ? false : null)}>Bekor qilish</button>
              <button className={`btn ${state.kind === 'confirm' && state.danger ? 'btn-danger-solid' : 'btn-primary'}`}>
                {state.ok ?? (state.kind === 'confirm' ? 'Tasdiqlash' : 'Saqlash')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </DialogContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDialog() {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error('useDialog DialogProvider ichida ishlatilishi kerak')
  return ctx
}
