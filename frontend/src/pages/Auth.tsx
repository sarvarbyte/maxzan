import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { Logo } from '../components/Logo'

function Hero() {
  return (
    <section className="auth-hero">
      <Logo size={56} light />
      <h2>Do'koningiz uchun aqlli yechim</h2>
      <ul>
        <li>Tovar va qoldiq bir joyda</li>
        <li>Rang va o'lcham bo'yicha aniq hisob</li>
        <li>Astatkani vaqtida ko'ring</li>
      </ul>
    </section>
  )
}

function PhoneInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="input-prefix">
      <span aria-hidden="true">+998</span>
      <input
        id={id}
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
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <div className="field">
            <label htmlFor="login-phone">Telefon raqam</label>
            <PhoneInput id="login-phone" value={phone} onChange={setPhone} />
          </div>
          <div className="field">
            <label htmlFor="login-pass">Parol</label>
            <input id="login-pass" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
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
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <div className="field">
            <label htmlFor="reg-shop">Do'kon nomi</label>
            <input id="reg-shop" className="input" value={form.shop_name} onChange={(e) => set('shop_name')(e.target.value)} placeholder="Masalan, Moda Butik" required />
          </div>
          <div className="field">
            <label htmlFor="reg-name">Ismingiz</label>
            <input id="reg-name" className="input" value={form.full_name} onChange={(e) => set('full_name')(e.target.value)} autoComplete="name" required />
          </div>
          <div className="field">
            <label htmlFor="reg-phone">Telefon raqam</label>
            <PhoneInput id="reg-phone" value={form.phone} onChange={set('phone')} />
          </div>
          <div className="field">
            <label htmlFor="reg-pass">Parol</label>
            <input id="reg-pass" aria-describedby="reg-pass-hint" className="input" type="password" autoComplete="new-password" minLength={6} value={form.password} onChange={(e) => set('password')(e.target.value)} required />
            <span id="reg-pass-hint" className="hint">Kamida 6 belgi, faqat raqamdan iborat bo'lmasin.</span>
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
