"""Demo biznes va tovarlar: python manage.py seed_demo

Kirish: +998 90 111 22 33 / maxzan2026
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from accounts.models import Shop, User
from inventory.models import Category, Product, Variant, Warehouse
from inventory.services import create_receipt

DEMO_PHONE = "+998901112233"
DEMO_PASSWORD = "maxzan2026"

PRODUCTS = [
    # nom, artikul, kategoriya, mavsum, tannarx, narx, ranglar, o'lchamlar, har variantga soni
    ("Qishki kurtka", "ART-001", "Kiyim-kechak", "winter", 380000, 540000, ["Qora", "Ko'k"], ["M", "L", "XL"], 2),
    ("Klassik ko'ylak", "ART-010", "Kiyim-kechak", "all", 120000, 189000, ["Oq", "Ko'k", "Qora"], ["S", "M", "L", "XL"], 4),
    ("Jinsi shim", "ART-028", "Kiyim-kechak", "all", 150000, 230000, ["Ko'k", "Qora"], ["30", "32", "34"], 5),
    ("Krossovka", "ART-047", "Oyoq kiyim", "all", 260000, 420000, ["Oq", "Qora"], ["40", "41", "42", "43"], 3),
    ("Ayollar sumkasi", "ART-063", "Sumka va aksessuar", "all", 210000, 350000, ["Qora", "Jigarrang"], [""], 6),
    ("Yozgi futbolka", "ART-072", "Kiyim-kechak", "summer", 60000, 99000, ["Oq", "Sariq"], ["S", "M", "L"], 8),
]


class Command(BaseCommand):
    help = "Demo biznes, ombor va tovarlarni yaratadi"

    @transaction.atomic
    def handle(self, *args, **options):
        if User.objects.filter(phone=DEMO_PHONE).exists():
            self.stdout.write(self.style.WARNING("Demo hisob allaqachon bor."))
            return

        shop = Shop.objects.create(name="Moda Butik (demo)")
        main = Warehouse.objects.create(shop=shop, name="Asosiy ombor", is_default=True)
        Warehouse.objects.create(shop=shop, name="2-do'kon")
        user = User.objects.create_user(DEMO_PHONE, DEMO_PASSWORD, full_name="Demo egasi", shop=shop)

        items = []
        for name, sku, cat, season, cost, price, colors, sizes, qty in PRODUCTS:
            category, _ = Category.objects.get_or_create(shop=shop, name=cat)
            product = Product.objects.create(
                shop=shop, name=name, sku=sku, category=category, season=season, cost_price=cost, sale_price=price
            )
            for i, color in enumerate(colors):
                for j, size in enumerate(sizes):
                    variant = Variant.objects.create(product=product, color=color, size=size)
                    # Bir nechta variant kam yoki tugagan bo'lsin.
                    n = max(qty - (i + j) % 4, 0)
                    if n:
                        items.append({"variant": variant, "quantity": n, "unit_cost": cost})

        create_receipt(shop=shop, warehouse=main, items=items, user=user, supplier="Ali Tekstil", note="Demo kirim")
        self.stdout.write(self.style.SUCCESS(f"Tayyor. Kirish: {DEMO_PHONE} / {DEMO_PASSWORD}"))
