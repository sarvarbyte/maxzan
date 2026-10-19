import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

function Hero() {
  return (
    <section className="auth-hero">
      <div className="brand">
        <img src="/icon.svg" alt="" /> Maxzan
      </div>
      <h2>Do'koningiz uchun aqlli yechim</h2>
      <ul>
        <li>Tovar va qoldiq bir joyda</li>
        <li>Rang va o'lcham bo'yicha aniq hisob</li>
        <li>Astatkani vaqtida ko'ring</li>
      </ul>
    </section>
  )
}

function PhoneInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="input-prefix">
      <span>+998</span>
      <input
        className="input"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="90 123 45 67"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
      />
    </div>
  )
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(phone, password)
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <Hero />
      <div className="auth-form">
        <form className="card" onSubmit={submit}>
          <h1>Tizimga kirish</h1>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="field">
            <label>Telefon raqam</label>
            <PhoneInput value={phone} onChange={setPhone} />
          </div>
          <div className="field">
            <label>Parol</label>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Kirilmoqda…' : 'Kirish'}
          </button>
          <p className="auth-switch">
            Hisobingiz yo'qmi? <Link to="/royxatdan-otish">Ro'yxatdan o'tish</Link>
          </p>
        </form>
      </div>
    </div>
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ shop_name: '', full_name: '', phone: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await register(form)
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <Hero />
      <div className="auth-form">
        <form className="card" onSubmit={submit}>
          <h1>Ro'yxatdan o'tish</h1>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="field">
            <label>Do'kon nomi</label>
            <input className="input" value={form.shop_name} onChange={(e) => set('shop_name')(e.target.value)} placeholder="Masalan, Moda Butik" required />
          </div>
          <div className="field">
            <label>Ismingiz</label>
            <input className="input" value={form.full_name} onChange={(e) => set('full_name')(e.target.value)} autoComplete="name" required />
          </div>
          <div className="field">
            <label>Telefon raqam</label>
            <PhoneInput value={form.phone} onChange={set('phone')} />
          </div>
          <div className="field">
            <label>Parol</label>
            <input className="input" type="password" autoComplete="new-password" minLength={6} value={form.password} onChange={(e) => set('password')(e.target.value)} required />
            <span className="hint">Kamida 6 belgi, faqat raqamdan iborat bo'lmasin.</span>
          </div>
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Yaratilmoqda…' : 'Hisob yaratish'}
          </button>
          <p className="auth-switch">
            Hisobingiz bormi? <Link to="/kirish">Kirish</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
