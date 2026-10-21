from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from accounts.models import Shop


class Warehouse(models.Model):
    """Do'kon yoki ombor (filial). Qoldiq shu darajada saqlanadi."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="warehouses")
    name = models.CharField("nomi", max_length=120)
    address = models.CharField("manzil", max_length=255, blank=True)
    is_default = models.BooleanField("asosiy", default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_default", "name"]
        constraints = [models.UniqueConstraint(fields=["shop", "name"], name="uniq_warehouse_name")]
        verbose_name = "ombor"
        verbose_name_plural = "omborlar"

    def __str__(self):
        return self.name


class Category(models.Model):
    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="categories")
    name = models.CharField("nomi", max_length=120)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["shop", "name"], name="uniq_category_name")]
        verbose_name = "kategoriya"
        verbose_name_plural = "kategoriyalar"

    def __str__(self):
        return self.name


class Product(models.Model):
    """Tovar modeli (masalan, 'Klassik ko'ylak'). Sotiladigan birlik esa Variant."""

    class Season(models.TextChoices):
        ALL_YEAR = "all", "Butun yil"
        WINTER = "winter", "Qish"
        SPRING = "spring", "Bahor"
        SUMMER = "summer", "Yoz"
        AUTUMN = "autumn", "Kuz"

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="products")
    name = models.CharField("nomi", max_length=200)
    sku = models.CharField("artikul", max_length=64, blank=True)
    category = models.ForeignKey(
        Category, on_delete=models.SET_NULL, null=True, blank=True, related_name="products"
    )
    season = models.CharField("mavsum", max_length=10, choices=Season.choices, default=Season.ALL_YEAR)
    # Narxlar so'mda, butun son.
    cost_price = models.PositiveBigIntegerField("tannarx", default=0)
    sale_price = models.PositiveBigIntegerField("sotish narxi", default=0)
    discount_percent = models.PositiveSmallIntegerField("chegirma %", default=0)
    brand = models.CharField("brend", max_length=80, blank=True)
    description = models.TextField("izoh", blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "sku"], condition=~Q(sku=""), name="uniq_product_sku"
            )
        ]
        verbose_name = "tovar"
        verbose_name_plural = "tovarlar"

    def __str__(self):
        return self.name

    @property
    def final_price(self) -> int:
        """Chegirma qo'llangan sotish narxi."""
        return self.sale_price * (100 - self.discount_percent) // 100


class Variant(models.Model):
    """Rang × o'lcham kombinatsiyasi."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variants")
    color = models.CharField("rang", max_length=60, blank=True)
    size = models.CharField("o'lcham", max_length=30, blank=True)
    barcode = models.CharField("shtrix-kod", max_length=64, blank=True)
    # Bo'sh bo'lsa model narxi ishlatiladi.
    sale_price = models.PositiveBigIntegerField("sotish narxi", null=True, blank=True)

    class Meta:
        ordering = ["id"]  # kiritilgan tartib: S, M, L, XL
        constraints = [
            models.UniqueConstraint(fields=["product", "color", "size"], name="uniq_variant_color_size")
        ]
        verbose_name = "variant"
        verbose_name_plural = "variantlar"

    def __str__(self):
        parts = [self.product.name, self.color, self.size]
        return " · ".join(p for p in parts if p)


class Stock(models.Model):
    """Variantning bitta ombordagi joriy qoldig'i. Faqat StockMovement orqali o'zgaradi."""

    variant = models.ForeignKey(Variant, on_delete=models.CASCADE, related_name="stocks")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name="stocks")
    quantity = models.IntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["variant", "warehouse"], name="uniq_stock"),
            models.CheckConstraint(condition=Q(quantity__gte=0), name="stock_non_negative"),
        ]


class Receipt(models.Model):
    """Kirim (nakladnoy)."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="receipts")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="receipts")
    supplier = models.CharField("yetkazib beruvchi", max_length=200, blank=True)
    note = models.CharField("izoh", max_length=255, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "kirim"
        verbose_name_plural = "kirimlar"


class ReceiptItem(models.Model):
    receipt = models.ForeignKey(Receipt, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(Variant, on_delete=models.PROTECT, related_name="receipt_items")
    quantity = models.PositiveIntegerField()
    unit_cost = models.PositiveBigIntegerField(default=0)


class StockMovement(models.Model):
    """Qoldiqdagi har bir o'zgarish tarixi (kirim, savdo, tuzatish, ko'chirish)."""

    class Kind(models.TextChoices):
        RECEIPT = "receipt", "Kirim"
        SALE = "sale", "Savdo"
        ADJUST = "adjust", "Tuzatish"
        TRANSFER = "transfer", "Ko'chirish"

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="movements")
    variant = models.ForeignKey(Variant, on_delete=models.PROTECT, related_name="movements")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="movements")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    quantity = models.IntegerField(help_text="Musbat: qo'shildi, manfiy: ayirildi")
    balance_after = models.IntegerField()
    receipt = models.ForeignKey(Receipt, on_delete=models.CASCADE, null=True, blank=True, related_name="movements")
    note = models.CharField(max_length=255, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class Transfer(models.Model):
    """Omborlararo ko'chirish."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="transfers")
    source = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="transfers_out")
    target = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="transfers_in")
    note = models.CharField("izoh", max_length=255, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name = "ko'chirish"
        verbose_name_plural = "ko'chirishlar"


class TransferItem(models.Model):
    transfer = models.ForeignKey(Transfer, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(Variant, on_delete=models.PROTECT, related_name="transfer_items")
    quantity = models.PositiveIntegerField()
