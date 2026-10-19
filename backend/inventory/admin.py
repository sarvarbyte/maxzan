from django.contrib import admin

from .models import Category, Product, Receipt, ReceiptItem, Stock, StockMovement, Variant, Warehouse


class VariantInline(admin.TabularInline):
    model = Variant
    extra = 0


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["name", "sku", "shop", "category", "season", "sale_price", "is_active"]
    list_filter = ["shop", "season", "is_active"]
    search_fields = ["name", "sku"]
    inlines = [VariantInline]


class ReceiptItemInline(admin.TabularInline):
    model = ReceiptItem
    extra = 0


@admin.register(Receipt)
class ReceiptAdmin(admin.ModelAdmin):
    list_display = ["id", "shop", "warehouse", "supplier", "created_at"]
    inlines = [ReceiptItemInline]


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ["created_at", "kind", "variant", "warehouse", "quantity", "balance_after"]
    list_filter = ["kind", "shop"]


admin.site.register([Warehouse, Category, Stock])
