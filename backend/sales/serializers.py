from rest_framework import serializers

from inventory.models import Variant, Warehouse
from inventory.serializers import ShopScopedPKField

from .models import Customer, DebtPayment, Sale, SaleItem


class SaleItemSerializer(serializers.ModelSerializer):
    variant = ShopScopedPKField(queryset=Variant.objects.select_related("product"), shop_path="product__shop")
    variant_label = serializers.CharField(source="variant.__str__", read_only=True)
    product = serializers.IntegerField(source="variant.product_id", read_only=True)
    quantity = serializers.IntegerField(min_value=1)
    unit_price = serializers.IntegerField(min_value=0, required=False)

    class Meta:
        model = SaleItem
        fields = ["variant", "variant_label", "product", "quantity", "unit_price"]


class SaleSerializer(serializers.ModelSerializer):
    warehouse = ShopScopedPKField(queryset=Warehouse.objects.all())
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    customer = ShopScopedPKField(queryset=Customer.objects.all(), allow_null=True, required=False)
    payment_label = serializers.CharField(source="get_payment_display", read_only=True)
    items = SaleItemSerializer(many=True)
    discount = serializers.IntegerField(min_value=0, required=False, default=0)
    subtotal = serializers.IntegerField(read_only=True)
    total = serializers.IntegerField(read_only=True)

    class Meta:
        model = Sale
        fields = [
            "id", "warehouse", "warehouse_name", "payment", "payment_label", "discount", "customer", "customer_name",
            "customer_phone", "items", "subtotal", "total", "created_at",
        ]
        read_only_fields = ["created_at"]

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("Savat bo'sh.")
        return items


class DebtPaymentSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.__str__", read_only=True, default=None)

    class Meta:
        model = DebtPayment
        fields = ["id", "amount", "note", "created_by_name", "created_at"]


class DebtSerializer(serializers.ModelSerializer):
    """Nasiya cheki: kim, qachon, qancha edi, qancha to'landi, qancha qoldi."""

    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    seller_name = serializers.CharField(source="created_by.__str__", read_only=True, default=None)
    total = serializers.IntegerField(source="total_due", read_only=True)
    paid = serializers.IntegerField(read_only=True)
    remaining = serializers.IntegerField(read_only=True)
    payments = DebtPaymentSerializer(many=True, read_only=True)
    items = serializers.SerializerMethodField()

    class Meta:
        model = Sale
        fields = ["id", "customer_name", "customer_phone", "created_at", "warehouse_name", "seller_name",
                  "total", "paid", "remaining", "items", "payments"]

    def get_items(self, sale):
        """Nima olgani: 'Polo futbolka · Qora · M' x 2."""
        return [{"label": str(i.variant), "quantity": i.quantity, "price": i.unit_price} for i in sale.items.all()]


class PayDebtSerializer(serializers.Serializer):
    amount = serializers.IntegerField(min_value=1)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class CustomerSerializer(serializers.ModelSerializer):
    """Mijoz kartochkasi va statistika (faqat sotuv summalari, tannarx yo'q)."""

    purchases = serializers.IntegerField(read_only=True, default=0)
    spent = serializers.IntegerField(read_only=True, default=0)
    last_purchase = serializers.DateTimeField(read_only=True, default=None)
    debt = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = ["id", "name", "phone", "note", "created_at", "purchases", "spent", "last_purchase", "debt"]
        read_only_fields = ["created_at"]

    def get_debt(self, customer):
        return self.context.get("debts", {}).get(customer.id, 0)

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Ismni kiriting.")
        return value.strip()

    def validate_phone(self, value):
        from accounts.serializers import phone_field_value

        phone = phone_field_value(value) if value.strip() else ""
        if phone:
            shop = self.context["request"].user.shop
            qs = Customer.objects.filter(shop=shop, phone=phone)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError("Bu telefon bilan mijoz allaqachon bor.")
        return phone
