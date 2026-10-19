import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { num, som } from '../format'
import { useApi } from '../hooks'
import type { Dashboard } from '../types'

export function DashboardPage() {
  const { user } = useAuth()
  const { data, loading, error } = useApi<Dashboard>('/dashboard/')

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Assalomu alaykum{user?.full_name ? `, ${user.full_name}` : ''}</h1>
          <p>{user?.shop.name}: tovar va qoldiq holati</p>
        </div>
        <div className="actions">
          <Link className="btn" to="/kirim/yangi">Kirim qilish</Link>
          <Link className="btn btn-primary" to="/tovarlar/yangi">+ Yangi tovar</Link>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading && !data && <div className="loading">Yuklanmoqda…</div>}
      {data && (
        <>
          <div className="grid grid-4">
            <div className="card stat">
              <span>Tovarlar</span>
              <b>{num(data.product_count)} model</b>
              <span>{num(data.variant_count)} variant</span>
            </div>
            <div className="card stat">
              <span>Jami qoldiq</span>
              <b>{num(data.total_units)} dona</b>
            </div>
            <div className="card stat">
              <span>Ombordagi tovar qiymati</span>
              <b>{som(data.stock_value_cost)}</b>
              <span>tannarx bo'yicha</span>
            </div>
            <Link to="/tovarlar?status=low" className="card stat warn" style={{ color: 'inherit' }}>
              <span>Kam qolgan / tugagan variant</span>
              <b>
                {data.low_variants} / <span style={{ color: 'var(--muted)', fontSize: 'inherit' }}>{data.out_variants}</span>
              </b>
              <span>ko'rish →</span>
            </Link>
          </div>
          {data.product_count === 0 && (
            <div className="card empty" style={{ marginTop: 16 }}>
              <b>Hali tovar yo'q</b>
              Birinchi tovaringizni rang va o'lchamlari bilan qo'shing.
              <div style={{ marginTop: 14 }}>
                <Link className="btn btn-primary" to="/tovarlar/yangi">+ Yangi tovar</Link>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}
