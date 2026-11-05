"""Demo do'konda har bir rol uchun bitta kirish hisobi: python manage.py seed_demo_users

Takroriy ishga tushirish xavfsiz: faqat shu ro'yxatdagi hisoblar yaratiladi yoki yangilanadi,
boshqa ma'lumotga tegilmaydi. Egasi (+998 90 111 22 33) seed_demo yaratganicha qoladi.
"""

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import User
from inventory.management.commands.seed_demo import DEMO_PASSWORD, DEMO_PHONE

# Sotuvchi omborga biriktirilmaydi: savdo sahifasida do'konni o'zi tanlaydi.
DEMO_USERS = [
    {"phone": "+998901112234", "full_name": "Diyor (demo sotuvchi)", "role": User.Role.SELLER},
]


class Command(BaseCommand):
    help = "Demo do'kon uchun har bir rolda kirish hisobi (parol: maxzan2026)"

    def handle(self, *args, **options):
        owner = User.objects.filter(phone=DEMO_PHONE).select_related("shop").first()
        if not owner or not owner.shop:
            raise CommandError("Demo do'kon topilmadi. Avval: python manage.py seed_demo")
        shop = owner.shop

        with transaction.atomic():
            for spec in DEMO_USERS:
                user = User.objects.filter(phone=spec["phone"]).first()
                if user and user.shop_id != shop.id:
                    raise CommandError(f"{spec['phone']} boshqa biznesga tegishli, o'zgartirilmadi.")
                created = user is None
                if created:
                    user = User(phone=spec["phone"], shop=shop)
                user.full_name = spec["full_name"]
                user.role = spec["role"]
                user.is_active = True
                user.set_password(DEMO_PASSWORD)
                user.save()
                self.stdout.write(f"{'yaratildi' if created else 'yangilandi'}: {user.phone} ({user.get_role_display()})")

        self.stdout.write(self.style.SUCCESS(f"Demo hisoblar tayyor: {shop.name}"))
