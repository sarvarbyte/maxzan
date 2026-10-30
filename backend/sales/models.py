from django.conf import settings
from django.db import models
from django.utils import timezone

from accounts.models import Shop
from inventory.models import Variant, Warehouse


class Sale(models.Model):
    """Bitta chek."""

    class Payment(models.TextChoices):
        CASH = "cash", "Naqd"
        CARD = "card", "Karta"
        ONLINE = "online", "Click / Payme"
        CREDIT = "credit", "Nasiya"

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="sales")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="sales")
    payment = models.CharField("to'lov turi", max_length=10, choices=Payment.choices, default=Payment.CASH)
    # Chekdagi qo'shimcha chegirma (so'm). Tovar chegirmasi narxning o'zida.
    discount = models.PositiveBigIntegerField("chegirma", default=0)
    customer_name = models.CharField("mijoz", max_length=120, blank=True)
    customer_phone = models.CharField("mijoz telefoni", max_length=20, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name = "savdo"
        verbose_name_plural = "savdolar"

    @property
    def subtotal(self) -> int:
        return sum(i.quantity * i.unit_price for i in self.items.all())

    @property
    def total(self) -> int:
        return max(self.subtotal - self.discount, 0)


class SaleItem(models.Model):
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(Variant, on_delete=models.PROTECT, related_name="sale_items")
    quantity = models.PositiveIntegerField()
    unit_price = models.PositiveBigIntegerField("sotilgan narx")
    # Foydani hisoblash uchun sotilgan paytdagi tannarx (0 = tannarx kiritilmagan).
    unit_cost = models.PositiveBigIntegerField("tannarx", default=0)


class DebtPayment(models.Model):
    """Nasiya cheki bo'yicha to'lov (FR-11). Qarz qoldig'i = chek summasi - to'lovlar."""

    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="payments")
    amount = models.PositiveBigIntegerField("summa")
    note = models.CharField("izoh", max_length=255, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["created_at", "id"]
        verbose_name = "nasiya to'lovi"
        verbose_name_plural = "nasiya to'lovlari"
