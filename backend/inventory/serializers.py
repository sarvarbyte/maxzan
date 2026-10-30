from django.db import transaction
from rest_framework import serializers

from accounts.permissions import is_owner

from .models import Category, Product, Receipt, ReceiptItem, StockMovement, Transfer, TransferItem, Variant, Warehouse


class ShopScopedPKField(serializers.PrimaryKeyRelatedField):
    """Faqat joriy foydalanuvchi biznesiga tegishli obyektlarni qabul qiladi."""

    def __init__(self, shop_path="shop", **kwargs):
        self.shop_path = shop_path
        super().__init__(**kwargs)

    def get_queryset(self):
        shop = self.context["request"].user.shop
        return self.queryset.filter(**{self.shop_path: shop})


class WarehouseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Warehouse
        fields = ["id", "name", "address", "is_default"]


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name"]


class VariantSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    color = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")
    size = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    stock_total = serializers.SerializerMethodField()
    stocks = serializers.SerializerMethodField()

    class Meta:
        model = Variant
        fields = ["id", "color", "size", "barcode", "sale_price", "stock_total", "stocks"]

    def get_stocks(self, variant):
        return [{"warehouse": s.warehouse_id, "quantity": s.quantity} for s in variant.stocks.all()]

    def get_stock_total(self, variant):
        return variant_qty(variant, self.context.get("warehouse"))


def variant_qty(variant, warehouse=None) -> int:
    """Variant qoldig'i: hamma omborlar yoki bitta ombor bo'yicha (prefetch qilingan stocks'dan)."""
    return sum(s.quantity for s in variant.stocks.all() if warehouse is None or s.warehouse_id == warehouse.id)


def product_status(total: int, variant_totals: list[int], threshold: int) -> str:
    if total == 0:
        return "out"
    if any(q <= threshold for q in variant_totals):
        return "low"
    return "ok"


class ProductSerializer(serializers.ModelSerializer):
    category = ShopScopedPKField(queryset=Category.objects.all(), allow_null=True, required=False)
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    season_label = serializers.CharField(source="get_season_display", read_only=True)
    discount_percent = serializers.IntegerField(min_value=0, max_value=90, required=False)
    final_price = serializers.IntegerField(read_only=True)
    variants = VariantSerializer(many=True, required=False)
    variant_count = serializers.SerializerMethodField()
    total_stock = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "name", "sku", "category", "category_name", "season", "season_label",
            "cost_price", "sale_price", "discount_percent", "final_price", "brand", "description", "is_active",
            "variants", "variant_count", "total_stock", "status", "created_at", "updated_at",
        ]
        read_only_fields = ["is_active", "created_at", "updated_at"]

    def to_representation(self, product):
        data = super().to_representation(product)
        request = self.context.get("request")
        if request and not is_owner(request.user):
            data.pop("cost_price", None)  # sotuvchi tannarxni ko'rmaydi (NFR-03)
        return data

    def _variant_totals(self, product):
        warehouse = self.context.get("warehouse")
        return [variant_qty(v, warehouse) for v in product.variants.all()]

    def get_variant_count(self, product):
        return len(product.variants.all())

    def get_total_stock(self, product):
        return sum(self._variant_totals(product))

    def get_status(self, product):
        totals = self._variant_totals(product)
        return product_status(sum(totals), totals, product.shop.low_stock_threshold)

    def validate_sku(self, value):
        value = value.strip()
        if value:
            shop = self.context["request"].user.shop
            qs = Product.objects.filter(shop=shop, sku__iexact=value)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError("Bu artikul boshqa tovarda bor.")
        return value

    def validate_variants(self, variants):
        seen = set()
        for v in variants:
            v["color"] = v.get("color", "").strip()
            v["size"] = v.get("size", "").strip()
            key = (v["color"].lower(), v["size"].lower())
            if key in seen:
                label = " · ".join(p for p in (v["color"], v["size"]) if p) or "bo'sh"
                raise serializers.ValidationError(f"Variant takrorlangan: {label}")
            seen.add(key)
        return variants

    @transaction.atomic
    def create(self, data):
        variants = data.pop("variants", None) or [{"color": "", "size": ""}]
        product = Product.objects.create(shop=self.context["request"].user.shop, **data)
        for v in variants:
            v.pop("id", None)
            Variant.objects.create(product=product, **v)
        return product

    @transaction.atomic
    def update(self, product, data):
        variants = data.pop("variants", None)
        for attr, value in data.items():
            setattr(product, attr, value)
        product.save()
        if variants is not None:
            self._sync_variants(product, variants)
        return product

    def _sync_variants(self, product, variants):
        existing = {v.id: v for v in product.variants.all()}
        keep_ids = {v["id"] for v in variants if v.get("id") in existing}

        for vid, variant in existing.items():
            if vid in keep_ids:
                continue
            if variant.movements.exists():
                raise serializers.ValidationError(
                    {"variants": [f"'{variant}' variantida harakatlar bor, uni o'chirib bo'lmaydi."]}
                )
            variant.delete()

        for v in variants:
            vid = v.pop("id", None)
            if vid in existing:
                Variant.objects.filter(pk=vid).update(**v)
            else:
                Variant.objects.create(product=product, **v)


class ReceiptItemSerializer(serializers.ModelSerializer):
    variant = ShopScopedPKField(queryset=Variant.objects.select_related("product"), shop_path="product__shop")
    variant_label = serializers.CharField(source="variant.__str__", read_only=True)
    quantity = serializers.IntegerField(min_value=1)
    unit_cost = serializers.IntegerField(min_value=0, required=False, default=0)

    class Meta:
        model = ReceiptItem
        fields = ["variant", "variant_label", "quantity", "unit_cost"]


class ReceiptSerializer(serializers.ModelSerializer):
    warehouse = ShopScopedPKField(queryset=Warehouse.objects.all())
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    items = ReceiptItemSerializer(many=True)
    total_quantity = serializers.SerializerMethodField()
    total_cost = serializers.SerializerMethodField()

    class Meta:
        model = Receipt
        fields = [
            "id", "warehouse", "warehouse_name", "supplier", "note", "items",
            "total_quantity", "total_cost", "created_at",
        ]

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("Kamida bitta qator kiriting.")
        return items

    def get_total_quantity(self, receipt):
        return sum(i.quantity for i in receipt.items.all())

    def get_total_cost(self, receipt):
        return sum(i.quantity * i.unit_cost for i in receipt.items.all())


class StockAdjustSerializer(serializers.Serializer):
    variant = ShopScopedPKField(queryset=Variant.objects.select_related("product"), shop_path="product__shop")
    warehouse = ShopScopedPKField(queryset=Warehouse.objects.all())
    quantity = serializers.IntegerField(min_value=0)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class StockMovementSerializer(serializers.ModelSerializer):
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    variant_label = serializers.CharField(source="variant.__str__", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            "id", "kind", "kind_label", "variant", "variant_label", "warehouse", "warehouse_name",
            "quantity", "balance_after", "note", "created_at",
        ]


class TransferItemSerializer(serializers.ModelSerializer):
    variant = ShopScopedPKField(queryset=Variant.objects.select_related("product"), shop_path="product__shop")
    variant_label = serializers.CharField(source="variant.__str__", read_only=True)
    quantity = serializers.IntegerField(min_value=1)

    class Meta:
        model = TransferItem
        fields = ["variant", "variant_label", "quantity"]


class TransferSerializer(serializers.ModelSerializer):
    source = ShopScopedPKField(queryset=Warehouse.objects.all())
    target = ShopScopedPKField(queryset=Warehouse.objects.all())
    source_name = serializers.CharField(source="source.name", read_only=True)
    target_name = serializers.CharField(source="target.name", read_only=True)
    items = TransferItemSerializer(many=True)
    total_quantity = serializers.SerializerMethodField()

    class Meta:
        model = Transfer
        fields = ["id", "source", "source_name", "target", "target_name", "note", "items", "total_quantity",
                  "created_at"]
        read_only_fields = ["created_at"]

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("Kamida bitta qator kiriting.")
        return items

    def get_total_quantity(self, transfer):
        return sum(i.quantity for i in transfer.items.all())
