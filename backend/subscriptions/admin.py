from django.contrib import admin

from .models import Subscription


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ["shop", "plan", "status", "trial_ends_at", "started_at"]
    list_filter = ["plan", "status"]
