from rest_framework import serializers

from inventory.models import Variant, Warehouse
from inventory.serializers import ShopScopedPKField

from .models import Sale, SaleItem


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
    payment_label = serializers.CharField(source="get_payment_display", read_only=True)
    items = SaleItemSerializer(many=True)
    discount = serializers.IntegerField(min_value=0, required=False, default=0)
    subtotal = serializers.IntegerField(read_only=True)
    total = serializers.IntegerField(read_only=True)

    class Meta:
        model = Sale
        fields = [
            "id", "warehouse", "warehouse_name", "payment", "payment_label", "discount", "customer_name",
            "customer_phone", "items", "subtotal", "total", "created_at",
        ]
        read_only_fields = ["created_at"]

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("Savat bo'sh.")
        return items
