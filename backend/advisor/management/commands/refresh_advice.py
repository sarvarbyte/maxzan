"""Barcha do'konlar uchun AI tavsiyalarini yangilaydi (cron uchun): python manage.py refresh_advice"""

from django.core.management.base import BaseCommand

from accounts.models import Shop
from advisor import services


class Command(BaseCommand):
    help = "AI tavsiyalarini yangilash"

    def handle(self, *args, **options):
        for shop in Shop.objects.all():
            services.refresh(shop, force=True)
            self.stdout.write(f"{shop.name}: yangilandi")
