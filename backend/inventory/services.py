"""Qoldiqni o'zgartiradigan yagona joy. Har o'zgarish StockMovement sifatida yoziladi."""

from django.db import transaction
from rest_framework.exceptions import ValidationError

from .models import Receipt, ReceiptItem, Stock, StockMovement, Transfer, TransferItem


@transaction.atomic
def move_stock(*, variant, warehouse, delta: int, kind: str, user=None, receipt=None, note: str = ""):
    Stock.objects.get_or_create(variant=variant, warehouse=warehouse)
    stock = Stock.objects.select_for_update().get(variant=variant, warehouse=warehouse)
    new_qty = stock.quantity + delta
    if new_qty < 0:
        raise ValidationError(f"{variant}: omborda yetarli emas (bor: {stock.quantity}).")
    stock.quantity = new_qty
    stock.save(update_fields=["quantity"])
    return StockMovement.objects.create(
        shop=warehouse.shop,
        variant=variant,
        warehouse=warehouse,
        kind=kind,
        quantity=delta,
        balance_after=new_qty,
        receipt=receipt,
        note=note,
        created_by=user,
    )


@transaction.atomic
def create_receipt(*, shop, warehouse, items, user=None, supplier: str = "", note: str = "", created_at=None) -> Receipt:
    receipt = Receipt.objects.create(
        shop=shop, warehouse=warehouse, supplier=supplier, note=note, created_by=user
    )
    if created_at:
        Receipt.objects.filter(pk=receipt.pk).update(created_at=created_at)
    for item in items:
        ReceiptItem.objects.create(
            receipt=receipt, variant=item["variant"], quantity=item["quantity"], unit_cost=item.get("unit_cost", 0)
        )
        m = move_stock(
            variant=item["variant"],
            warehouse=warehouse,
            delta=item["quantity"],
            kind=StockMovement.Kind.RECEIPT,
            user=user,
            receipt=receipt,
        )
        if created_at:
            StockMovement.objects.filter(pk=m.pk).update(created_at=created_at)
    return receipt


@transaction.atomic
def set_stock(*, variant, warehouse, quantity: int, user=None, note: str = ""):
    """Sanashdan keyin qoldiqni aniq songa keltirish."""
    current = Stock.objects.filter(variant=variant, warehouse=warehouse).values_list("quantity", flat=True).first() or 0
    delta = quantity - current
    if delta == 0:
        return None
    return move_stock(
        variant=variant, warehouse=warehouse, delta=delta, kind=StockMovement.Kind.ADJUST, user=user, note=note
    )


@transaction.atomic
def create_transfer(*, shop, source, target, items, user=None, note: str = "", created_at=None):
    if source == target:
        raise ValidationError("Qayerdan va qayerga bir xil ombor bo'lmasin.")
    transfer = Transfer.objects.create(shop=shop, source=source, target=target, note=note, created_by=user)
    if created_at:
        Transfer.objects.filter(pk=transfer.pk).update(created_at=created_at)
    for item in items:
        TransferItem.objects.create(transfer=transfer, variant=item["variant"], quantity=item["quantity"])
        label = f"{source.name} → {target.name}"
        for wh, delta in ((source, -item["quantity"]), (target, item["quantity"])):
            m = move_stock(variant=item["variant"], warehouse=wh, delta=delta, kind=StockMovement.Kind.TRANSFER,
                           user=user, note=label)
            if created_at:
                StockMovement.objects.filter(pk=m.pk).update(created_at=created_at)
    return transfer
