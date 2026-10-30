import { createPortal } from 'react-dom'
import { date, phone, som } from '../format'
import type { Sale } from '../types'

/**
 * Chop etiladigan chek (80 mm termoprinter yoki oddiy A4).
 * Ekranda ko'rinmaydi; window.print() chaqirilganda faqat shu blok chiqadi (styles.css: @media print).
 */
export function PrintReceipt({ sale, shopName, seller, shopPhone }: { sale: Sale; shopName: string; seller: string; shopPhone?: string }) {
  return createPortal(
    <div className="print-receipt" aria-hidden="true">
      <div className="r-center">
        <b className="r-shop">{shopName}</b>
        {shopPhone && <div>{phone(shopPhone)}</div>}
        <div>{sale.warehouse_name}</div>
      </div>
      <div className="r-line" />
      <div className="r-row"><span>Chek</span><span>#{sale.id}</span></div>
      <div className="r-row"><span>Sana</span><span>{date(sale.created_at)}</span></div>
      <div className="r-row"><span>Sotuvchi</span><span>{seller}</span></div>
      {sale.customer_name && <div className="r-row"><span>Mijoz</span><span>{sale.customer_name}</span></div>}
      <div className="r-line" />
      {sale.items.map((i) => (
        <div key={i.variant} className="r-item">
          <div>{i.variant_label}</div>
          <div className="r-row"><span>{i.quantity} × {som(i.unit_price)}</span><span>{som(i.quantity * i.unit_price)}</span></div>
        </div>
      ))}
      <div className="r-line" />
      {sale.discount > 0 && (
        <>
          <div className="r-row"><span>Summa</span><span>{som(sale.subtotal)}</span></div>
          <div className="r-row"><span>Chegirma</span><span>−{som(sale.discount)}</span></div>
        </>
      )}
      <div className="r-row r-total"><span>JAMI</span><span>{som(sale.total)}</span></div>
      <div className="r-row"><span>To'lov</span><span>{sale.payment_label}</span></div>
      {sale.payment === 'credit' && <div className="r-center"><b>Nasiya: {som(sale.total)} qarz</b></div>}
      <div className="r-line" />
      <div className="r-center">Xaridingiz uchun rahmat!</div>
    </div>,
    document.body,
  )
}
