from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import Shop, User


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ["name", "low_stock_threshold", "created_at"]


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ["phone"]
    list_display = ["phone", "full_name", "shop", "role", "is_staff"]
    search_fields = ["phone", "full_name"]
    fieldsets = (
        (None, {"fields": ("phone", "password")}),
        ("Ma'lumot", {"fields": ("full_name", "shop", "role")}),
        ("Ruxsatlar", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("phone", "password1", "password2", "shop", "role")}),)
