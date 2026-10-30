from django.db import models, transaction
from django.db.models import F, OuterRef, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from inventory.models import StockMovement
from inventory.services import move_stock

from .models import DebtPayment, Sale, SaleItem


@transaction.atomic
def create_sale(*, shop, warehouse, items, user=None, payment=Sale.Payment.CASH, discount=0,
                customer_name="", customer_phone="", created_at=None) -> Sale:
    if payment == Sale.Payment.CREDIT and not customer_name.strip():
        raise ValidationError("Nasiya uchun mijoz ismini kiriting.")
    sale = Sale.objects.create(
        shop=shop, warehouse=warehouse, payment=payment, discount=discount, customer_name=customer_name,
        customer_phone=customer_phone, created_by=user, created_at=created_at or timezone.now(),
    )
    for item in items:
        variant = item["variant"]
        product = variant.product
        price = item.get("unit_price")
        if price is None:
            price = variant.sale_price or product.final_price
        SaleItem.objects.create(
            sale=sale, variant=variant, quantity=item["quantity"], unit_price=price, unit_cost=product.cost_price
        )
        movement = move_stock(
            variant=variant, warehouse=warehouse, delta=-item["quantity"], kind=StockMovement.Kind.SALE,
            user=user, note=f"Chek #{sale.id}",
        )
        if created_at:
            StockMovement.objects.filter(pk=movement.pk).update(created_at=created_at)
    if discount > sale.subtotal:
        raise ValidationError("Chegirma chek summasidan katta bo'lishi mumkin emas.")
    return sale


# ---------------------------------------------------------------- nasiya

def credit_sales(shop):
    """Nasiya cheklari: har biriga total, paid va remaining (qolgan qarz) hisoblab qo'shiladi."""
    big = models.BigIntegerField()
    gross = (SaleItem.objects.filter(sale=OuterRef("pk")).values("sale")
             .annotate(s=Sum(F("quantity") * F("unit_price"))).values("s"))
    paid = DebtPayment.objects.filter(sale=OuterRef("pk")).values("sale").annotate(s=Sum("amount")).values("s")
    return (
        Sale.objects.filter(shop=shop, payment=Sale.Payment.CREDIT)
        .annotate(
            gross=Coalesce(Subquery(gross, output_field=big), Value(0), output_field=big),
            paid=Coalesce(Subquery(paid, output_field=big), Value(0), output_field=big),
        )
        .annotate(total_due=F("gross") - F("discount"))
        .annotate(remaining=F("total_due") - F("paid"))
    )


@transaction.atomic
def add_payment(*, sale, amount: int, user=None, note: str = "") -> DebtPayment:
    sale = Sale.objects.select_for_update().get(pk=sale.pk)  # bir vaqtda ikki to'lov qarzdan oshmasin
    remaining = credit_sales(sale.shop).get(pk=sale.pk).remaining
    if remaining <= 0:
        raise ValidationError("Bu nasiya allaqachon to'liq to'langan.")
    if amount > remaining:
        raise ValidationError(f"To'lov qarzdan katta bo'lmasin. Qolgan qarz: {remaining:,} so'm.".replace(",", " "))
    return DebtPayment.objects.create(sale=sale, amount=amount, note=note, created_by=user)
