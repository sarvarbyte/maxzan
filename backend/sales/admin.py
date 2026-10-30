from django.contrib import admin

from .models import Customer, DebtPayment, Sale, SaleItem


class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0


class DebtPaymentInline(admin.TabularInline):
    model = DebtPayment
    extra = 0


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    list_display = ["id", "shop", "warehouse", "payment", "customer_name", "created_at"]
    list_filter = ["payment", "shop"]
    inlines = [SaleItemInline, DebtPaymentInline]


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ["id", "name", "phone", "shop", "created_at"]
    search_fields = ["name", "phone"]
