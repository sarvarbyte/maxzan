from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from inventory.models import StockMovement
from inventory.services import move_stock

from .models import Sale, SaleItem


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
