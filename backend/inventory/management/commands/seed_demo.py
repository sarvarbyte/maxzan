"""Demo biznes: ~100 ta tovar, 3 ta do'kon va 4 oylik kirim/savdo tarixi.

    python manage.py seed_demo            # demo hisob bo'lmasa yaratadi
    python manage.py seed_demo --reset    # demo hisobni o'chirib, qaytadan yaratadi

Kirish: +998 90 111 22 33 / maxzan2026

Tarix shunday tuzilgan: yozgi tovarlar avgust oxirigacha sotilib, keyin to'xtaydi (mavsumi o'tgan),
qishki tovarlar endi sotila boshlaydi (kuzatish), bir qism tovarlar umuman sotilmaydi (astatka),
tez sotiladiganlarining ba'zi o'lchamlari tugab qoladi (kam qolgan).
"""

import random
from collections import defaultdict
from datetime import datetime, time, timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import Shop, User
from inventory.models import Category, Product, Receipt, Stock, StockMovement, Transfer, Variant, Warehouse
from inventory.services import create_receipt, create_transfer
from sales.models import Customer, DebtPayment, Sale
from sales.services import create_sale

DEMO_PHONE = "+998901112233"
DEMO_PASSWORD = "maxzan2026"
HISTORY_DAYS = 120

CLOTHES = ["S", "M", "L", "XL"]
CLOTHES_WIDE = ["S", "M", "L", "XL", "XXL"]
KIDS = ["104", "116", "128", "140"]
PANTS = ["30", "32", "34", "36"]
SHOES = ["39", "40", "41", "42", "43", "44"]
WOMEN_SHOES = ["36", "37", "38", "39", "40"]
ONE = [""]

# kategoriya, nom, mavsum, tannarx, narx, ranglar, o'lchamlar, tur (hot/normal/slow/dead)
CATALOG = [
    # --- Kiyim-kechak: butun yil
    ("Kiyim-kechak", "Klassik ko'ylak", "all", 120000, 189000, ["Oq", "Ko'k", "Qora"], CLOTHES, "hot"),
    ("Kiyim-kechak", "Slim ko'ylak", "all", 135000, 210000, ["Oq", "Havorang"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Katak ko'ylak", "all", 110000, 175000, ["Qizil", "Ko'k"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Jinsi shim", "all", 150000, 230000, ["Ko'k", "Qora"], PANTS, "hot"),
    ("Kiyim-kechak", "Klassik shim", "all", 140000, 220000, ["Qora", "Kulrang"], PANTS, "normal"),
    ("Kiyim-kechak", "Chino shim", "all", 130000, 205000, ["Bej", "Ko'k"], PANTS, "slow"),
    ("Kiyim-kechak", "Sport shim", "all", 90000, 145000, ["Qora", "Kulrang"], CLOTHES, "hot"),
    ("Kiyim-kechak", "Polo futbolka", "all", 70000, 119000, ["Oq", "Qora", "Ko'k"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Basic futbolka", "all", 45000, 79000, ["Oq", "Qora", "Kulrang"], CLOTHES, "hot"),
    ("Kiyim-kechak", "Erkaklar kostyumi", "all", 650000, 980000, ["Qora", "To'q ko'k"], CLOTHES_WIDE, "slow"),
    ("Kiyim-kechak", "Klassik jilet", "all", 180000, 290000, ["Qora", "Kulrang"], CLOTHES, "dead"),
    ("Kiyim-kechak", "Ayollar bluzkasi", "all", 95000, 159000, ["Oq", "Pushti", "Bej"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Ayollar ko'ylagi (uzun)", "all", 210000, 340000, ["Qora", "Bordo", "Yashil"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Yubka midi", "all", 120000, 195000, ["Qora", "Bej"], CLOTHES, "slow"),
    ("Kiyim-kechak", "Plisse yubka", "all", 130000, 210000, ["Bordo", "Qora"], CLOTHES, "dead"),
    ("Kiyim-kechak", "Ayollar shimi", "all", 140000, 225000, ["Qora", "Bej", "Oq"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Ayollar jinsi", "all", 160000, 250000, ["Ko'k", "Qora"], ["26", "28", "30", "32"], "hot"),
    ("Kiyim-kechak", "Kardigan", "all", 150000, 240000, ["Bej", "Kulrang"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Hudi", "all", 160000, 260000, ["Qora", "Kulrang", "Yashil"], CLOTHES_WIDE, "hot"),
    ("Kiyim-kechak", "Svitshot", "all", 130000, 210000, ["Qora", "Bej"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Bolalar futbolkasi", "all", 35000, 59000, ["Oq", "Sariq", "Ko'k"], KIDS, "normal"),
    ("Kiyim-kechak", "Bolalar jinsi", "all", 80000, 129000, ["Ko'k"], KIDS, "normal"),
    ("Kiyim-kechak", "Bolalar ko'ylagi", "all", 70000, 115000, ["Oq", "Pushti"], KIDS, "slow"),
    ("Kiyim-kechak", "Pijama to'plami", "all", 90000, 149000, ["Ko'k", "Pushti"], CLOTHES, "slow"),
    ("Kiyim-kechak", "Erkaklar mayka", "all", 25000, 45000, ["Oq", "Qora"], CLOTHES, "hot"),
    ("Kiyim-kechak", "Paypoq to'plami (5 juft)", "all", 30000, 55000, ["Qora", "Oq"], ONE, "hot"),
    ("Kiyim-kechak", "Atlas ko'ylak", "all", 260000, 420000, ["Qizil", "Yashil"], CLOTHES, "dead"),
    ("Kiyim-kechak", "Kelinlik to'plami", "all", 900000, 1450000, ["Oq"], ["S", "M"], "dead"),
    ("Kiyim-kechak", "Smoking", "all", 850000, 1300000, ["Qora"], CLOTHES, "dead"),
    ("Kiyim-kechak", "Erkaklar galstugi", "all", 40000, 75000, ["Qora", "Bordo", "To'q ko'k"], ONE, "slow"),
    # --- Kiyim-kechak: kuz
    ("Kiyim-kechak", "Yengil kurtka", "autumn", 280000, 450000, ["Qora", "Bej", "Xaki"], CLOTHES, "hot"),
    ("Kiyim-kechak", "Trench palto", "autumn", 420000, 650000, ["Bej", "Qora"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Jinsi kurtka", "autumn", 220000, 350000, ["Ko'k"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Yupqa sviter", "autumn", 140000, 225000, ["Kulrang", "Bordo", "Qora"], CLOTHES, "hot"),
    ("Kiyim-kechak", "Bomber kurtka", "autumn", 260000, 410000, ["Qora", "Yashil"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Vodolazka", "autumn", 75000, 125000, ["Qora", "Oq", "Bej"], CLOTHES, "hot"),
    # --- Kiyim-kechak: qish
    ("Kiyim-kechak", "Qishki kurtka", "winter", 380000, 540000, ["Qora", "Ko'k"], CLOTHES_WIDE, "normal"),
    ("Kiyim-kechak", "Pufak kurtka", "winter", 450000, 690000, ["Qora", "Bej", "Qizil"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Qishki palto", "winter", 620000, 950000, ["Qora", "Kulrang"], CLOTHES, "slow"),
    ("Kiyim-kechak", "Dublyonka", "winter", 1100000, 1650000, ["Jigarrang", "Qora"], CLOTHES, "slow"),
    ("Kiyim-kechak", "Jun sviter", "winter", 190000, 299000, ["Kulrang", "Bej", "Bordo"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Termo ichki kiyim", "winter", 85000, 139000, ["Qora"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Bolalar qishki kombinezoni", "winter", 320000, 490000, ["Ko'k", "Pushti"], KIDS, "normal"),
    ("Kiyim-kechak", "Qishki shim (issiq)", "winter", 170000, 270000, ["Qora"], PANTS, "slow"),
    # --- Kiyim-kechak: bahor
    ("Kiyim-kechak", "Bahorgi plashch", "spring", 340000, 520000, ["Bej", "Zaytun"], CLOTHES, "slow"),
    ("Kiyim-kechak", "Gulli ko'ylak", "spring", 150000, 239000, ["Pushti", "Havorang"], CLOTHES, "slow"),
    # --- Kiyim-kechak: yoz
    ("Kiyim-kechak", "Yozgi futbolka", "summer", 60000, 99000, ["Oq", "Sariq", "Havorang"], CLOTHES, "hot"),
    ("Kiyim-kechak", "Shorti", "summer", 80000, 129000, ["Bej", "Ko'k", "Qora"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Zig'ir ko'ylak", "summer", 140000, 220000, ["Oq", "Bej"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Yozgi sarafan", "summer", 130000, 210000, ["Sariq", "Oq", "Havorang"], CLOTHES, "normal"),
    ("Kiyim-kechak", "Suzish kiyimi", "summer", 110000, 179000, ["Qora", "Ko'k"], CLOTHES, "slow"),
    ("Kiyim-kechak", "Yozgi shim (zig'ir)", "summer", 120000, 195000, ["Oq", "Bej"], PANTS, "slow"),
    ("Kiyim-kechak", "Bolalar shortisi", "summer", 40000, 69000, ["Ko'k", "Sariq"], KIDS, "normal"),
    # --- Oyoq kiyim
    ("Oyoq kiyim", "Krossovka", "all", 260000, 420000, ["Oq", "Qora"], SHOES, "hot"),
    ("Oyoq kiyim", "Yugurish krossovkasi", "all", 310000, 490000, ["Qora", "Kulrang"], SHOES, "normal"),
    ("Oyoq kiyim", "Kedi", "all", 140000, 225000, ["Oq", "Qora"], SHOES, "hot"),
    ("Oyoq kiyim", "Klassik tufli", "all", 350000, 560000, ["Qora", "Jigarrang"], SHOES, "normal"),
    ("Oyoq kiyim", "Loafer", "all", 290000, 460000, ["Jigarrang", "Qora"], SHOES, "slow"),
    ("Oyoq kiyim", "Ayollar tufli (poshnali)", "all", 260000, 420000, ["Qora", "Bej", "Qizil"], WOMEN_SHOES, "normal"),
    ("Oyoq kiyim", "Ayollar baletkasi", "all", 150000, 239000, ["Qora", "Bej"], WOMEN_SHOES, "normal"),
    ("Oyoq kiyim", "Ayollar krossovkasi", "all", 240000, 380000, ["Oq", "Pushti"], WOMEN_SHOES, "hot"),
    ("Oyoq kiyim", "Bolalar krossovkasi", "all", 150000, 239000, ["Ko'k", "Pushti"], ["28", "30", "32", "34"], "normal"),
    ("Oyoq kiyim", "Uy shippagi", "all", 45000, 79000, ["Kulrang", "Ko'k"], ["38-39", "40-41", "42-43"], "slow"),
    ("Oyoq kiyim", "Charm tufli (to'y uchun)", "all", 520000, 820000, ["Qora"], SHOES, "dead"),
    ("Oyoq kiyim", "Ayollar etigi", "autumn", 480000, 750000, ["Qora", "Jigarrang"], WOMEN_SHOES, "normal"),
    ("Oyoq kiyim", "Chelsi botinka", "autumn", 420000, 650000, ["Qora", "Jigarrang"], SHOES, "normal"),
    ("Oyoq kiyim", "Qishki botinka", "winter", 520000, 790000, ["Qora", "Jigarrang"], SHOES, "normal"),
    ("Oyoq kiyim", "Ugg etik", "winter", 380000, 590000, ["Bej", "Qora"], WOMEN_SHOES, "slow"),
    ("Oyoq kiyim", "Bolalar qishki etigi", "winter", 250000, 390000, ["Ko'k", "Pushti"], ["28", "30", "32"], "normal"),
    ("Oyoq kiyim", "Sandal", "summer", 120000, 195000, ["Jigarrang", "Qora"], SHOES, "normal"),
    ("Oyoq kiyim", "Shlyopanets", "summer", 35000, 59000, ["Qora", "Ko'k"], SHOES, "hot"),
    ("Oyoq kiyim", "Ayollar sandali", "summer", 140000, 225000, ["Oq", "Bej"], WOMEN_SHOES, "normal"),
    ("Oyoq kiyim", "Espadrili", "summer", 110000, 179000, ["Bej", "Ko'k"], SHOES, "slow"),
    # --- Sumka va aksessuar
    ("Sumka va aksessuar", "Ayollar sumkasi", "all", 210000, 350000, ["Qora", "Jigarrang", "Bej"], ONE, "hot"),
    ("Sumka va aksessuar", "Kross-bodi sumka", "all", 160000, 259000, ["Qora", "Oq"], ONE, "normal"),
    ("Sumka va aksessuar", "Klatch", "all", 120000, 199000, ["Qora", "Oltin rang"], ONE, "slow"),
    ("Sumka va aksessuar", "Ryukzak", "all", 180000, 290000, ["Qora", "Kulrang", "Ko'k"], ONE, "hot"),
    ("Sumka va aksessuar", "Maktab ryukzagi", "all", 150000, 239000, ["Ko'k", "Pushti"], ONE, "normal"),
    ("Sumka va aksessuar", "Erkaklar portfeli", "all", 320000, 510000, ["Qora", "Jigarrang"], ONE, "slow"),
    ("Sumka va aksessuar", "Sport sumkasi", "all", 140000, 225000, ["Qora"], ONE, "normal"),
    ("Sumka va aksessuar", "Yo'l chamadoni", "all", 450000, 720000, ["Qora", "Kulrang"], ["S", "M", "L"], "dead"),
    ("Sumka va aksessuar", "Erkaklar hamyoni", "all", 80000, 135000, ["Qora", "Jigarrang"], ONE, "hot"),
    ("Sumka va aksessuar", "Ayollar hamyoni", "all", 90000, 149000, ["Qizil", "Qora", "Pushti"], ONE, "normal"),
    ("Sumka va aksessuar", "Kartochka g'ilofi", "all", 35000, 59000, ["Qora", "Jigarrang"], ONE, "normal"),
    ("Sumka va aksessuar", "Charm kamar", "all", 70000, 119000, ["Qora", "Jigarrang"], ["100", "110", "120"], "hot"),
    ("Sumka va aksessuar", "Ayollar kamari", "all", 55000, 89000, ["Qora", "Bej"], ONE, "slow"),
    ("Sumka va aksessuar", "Quyosh ko'zoynagi", "summer", 90000, 149000, ["Qora", "Jigarrang"], ONE, "normal"),
    ("Sumka va aksessuar", "Plyaj sumkasi", "summer", 75000, 125000, ["Bej", "Oq"], ONE, "slow"),
    ("Sumka va aksessuar", "Panama shlyapa", "summer", 50000, 85000, ["Bej", "Oq"], ONE, "normal"),
    ("Sumka va aksessuar", "Qishki shapka", "winter", 45000, 79000, ["Qora", "Kulrang", "Bordo"], ONE, "normal"),
    ("Sumka va aksessuar", "Sharf", "winter", 60000, 99000, ["Kulrang", "Bej", "Qizil"], ONE, "normal"),
    ("Sumka va aksessuar", "Charm qo'lqop", "winter", 90000, 149000, ["Qora", "Jigarrang"], ["S", "M", "L"], "slow"),
    ("Sumka va aksessuar", "Jun ro'mol", "autumn", 85000, 139000, ["Bordo", "Bej"], ONE, "normal"),
    ("Sumka va aksessuar", "Kepka", "all", 40000, 69000, ["Qora", "Oq", "Ko'k"], ONE, "normal"),
    ("Sumka va aksessuar", "Soat (klassik)", "all", 280000, 450000, ["Qora", "Kumush"], ONE, "slow"),
    ("Sumka va aksessuar", "Bijuteriya to'plami", "all", 60000, 99000, ["Oltin rang", "Kumush"], ONE, "dead"),
    ("Sumka va aksessuar", "Soyabon", "spring", 70000, 115000, ["Qora", "Ko'k"], ONE, "slow"),
    ("Kiyim-kechak", "Futbolka oversize", "all", 65000, 109000, ["Qora", "Oq", "Bej"], CLOTHES, "normal"),
    ("Oyoq kiyim", "Mokasin", "all", 230000, 360000, ["Jigarrang", "Ko'k"], SHOES, "slow"),
    ("Sumka va aksessuar", "Noutbuk sumkasi", "all", 190000, 299000, ["Qora", "Kulrang"], ONE, "slow"),
]

BRANDS = ["Uz Moda", "Navro'z", "Ipak Yo'li", "Bek Tekstil", "Samarqand Style", "Toshkent Line", "Orzu"]
SUPPLIERS = ["Ali Tekstil", "Bek Textile", "Abu Saxiy bozori", "Turkiya importi", "Chorsu ulgurji", "Orient Shoes"]
# 28 ta mijoz. Birinchi 12 tasi doimiy (tez-tez keladi), qolganlari vaqti-vaqti bilan.
CUSTOMERS = [
    ("Dilnoza Karimova", "+998901234567"), ("Jasur Toshmatov", "+998935551122"),
    ("Malika Yusupova", "+998977003344"), ("Sardor Rahimov", "+998946667788"),
    ("Nodira Aliyeva", "+998909998877"), ("Bekzod Qodirov", "+998991112244"),
    ("Gulnora Saidova", "+998901002030"), ("Otabek Ergashev", "+998933004050"),
    ("Shahnoza Mirzayeva", "+998977106070"), ("Akmal Nurmatov", "+998946208090"),
    ("Zarina Xolmatova", "+998909301122"), ("Rustam Abdullayev", "+998991403344"),
    ("Feruza Ismoilova", "+998901505566"), ("Sanjar Qurbonov", "+998935607788"),
    ("Madina Rasulova", "+998977709900"), ("Doniyor Hamidov", "+998946801212"),
    ("Kamola Sobirova", "+998909903434"), ("Javohir Usmonov", "+998991015656"),
    ("Nigora Tursunova", "+998901127878"), ("Ulug'bek Fayziyev", "+998935239090"),
    ("Sevara Jo'rayeva", "+998977341313"), ("Bobur Olimov", "+998946452424"),
    ("Lola Nazarova", "+998909563535"), ("Shoxrux Yo'ldoshev", "+998991674646"),
    ("Mohira Qosimova", "+998901785757"), ("Ilhom Karimov", "+998935896868"),
    ("Dildora Ahmedova", "+998977907979"), ("Temur Xasanov", "+998946018181"),
]
REGULARS = CUSTOMERS[:12]
# Bir kunda model sotilish ehtimoliga ta'sir qiladi.
DEMAND = {"hot": 0.8, "normal": 0.35, "slow": 0.05, "dead": 0.0}
STOCK = {"hot": (8, 14), "normal": (4, 8), "slow": (2, 5), "dead": (2, 4)}


def season_factor(season: str, month: int) -> float:
    """Oy bo'yicha mavsumiy talab (tarix iyun-oktyabr oylarini qamraydi)."""
    table = {
        "summer": {6: 1.4, 7: 1.5, 8: 1.0},
        "autumn": {9: 1.3, 10: 1.5, 11: 1.2},
        "winter": {10: 0.1, 11: 1.0, 12: 1.5, 1: 1.5, 2: 1.0},
        "spring": {3: 1.2, 4: 1.4, 5: 1.0},
    }
    if season == "all":
        return 1.0
    return table[season].get(month, 0.15 if season == "autumn" else 0.0)


class Command(BaseCommand):
    help = "Demo biznes: ~100 tovar, 3 do'kon va 4 oylik savdo tarixi"

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Mavjud demo hisobni o'chirib qayta yaratish")

    def handle(self, *args, reset=False, **options):
        existing = User.objects.filter(phone=DEMO_PHONE).select_related("shop").first()
        if existing:
            if not reset:
                self.stdout.write(self.style.WARNING("Demo hisob allaqachon bor. Qayta yaratish: --reset"))
                return
        with transaction.atomic():
            if existing:
                shop = existing.shop
                existing.delete()
                if shop:
                    self._delete_shop(shop)
            self._build()

    def _delete_shop(self, shop):
        # PROTECT bog'lanishlar sababli tartib bilan o'chiramiz.
        Sale.objects.filter(shop=shop).delete()
        Customer.objects.filter(shop=shop).delete()
        StockMovement.objects.filter(shop=shop).delete()
        Transfer.objects.filter(shop=shop).delete()
        Receipt.objects.filter(shop=shop).delete()
        shop.delete()

    def _build(self):
        rnd = random.Random(2026)
        now = timezone.now()
        today = timezone.localdate()
        tz = timezone.get_current_timezone()

        def moment(day_offset, hour=None):
            day = today - timedelta(days=day_offset)
            h = hour if hour is not None else rnd.randint(10, 20)
            dt = timezone.make_aware(datetime.combine(day, time(h, rnd.randint(0, 59))), tz)
            return min(dt, now - timedelta(minutes=rnd.randint(5, 90)))

        shop = Shop.objects.create(name="Moda Butik (demo)")
        main = Warehouse.objects.create(shop=shop, name="Asosiy ombor", address="Chilonzor, 9-kvartal", is_default=True)
        store2 = Warehouse.objects.create(shop=shop, name="2-do'kon", address="Yunusobod bozori")
        store3 = Warehouse.objects.create(shop=shop, name="3-do'kon", address="Sergeli savdo markazi")
        stores = [main, store2, store3]
        user = User.objects.create_user(DEMO_PHONE, DEMO_PASSWORD, full_name="Sarvar", shop=shop)

        categories = {}
        products = []  # (product, variants, kind)
        for idx, (cat, name, season, cost, price, colors, sizes, kind) in enumerate(CATALOG, start=1):
            if cat not in categories:
                categories[cat] = Category.objects.create(shop=shop, name=cat)
            if idx % 19 == 0:
                cost = 0  # tannarxi kiritilmagan tovarlar ("foyda taxminiy")
            product = Product.objects.create(
                shop=shop, name=name, sku=f"ART-{idx:03d}", category=categories[cat], season=season,
                cost_price=cost, sale_price=price, brand=rnd.choice(BRANDS),
            )
            variants = [Variant.objects.create(product=product, color=c, size=s) for c in colors for s in sizes]
            products.append((product, variants, kind))

        stock = defaultdict(int)  # (variant_id, warehouse_id) -> soni

        def receive(day_offset, rows):
            if not rows:
                return
            create_receipt(shop=shop, warehouse=main, items=rows, user=user, supplier=rnd.choice(SUPPLIERS),
                           note=f"Nakladnoy №{rnd.randint(100, 999)}", created_at=moment(day_offset, 9))
            for r in rows:
                stock[(r["variant"].id, main.id)] += r["quantity"]

        def pay_debt(sale, day_offset):
            """Real hayotdagidek: eski nasiyalarning ko'pi to'langan, ba'zisi qisman, yangilari ochiq."""
            if day_offset < 10:
                return  # oxirgi 10 kundagi nasiyalar hali to'lanmagan
            r = rnd.random()
            total = sale.total
            if r < 0.75:
                parts = [total] if rnd.random() < 0.6 else [total // 2, total - total // 2]
            elif r < 0.9:
                parts = [(total // 2 // 1000) * 1000]  # qisman
            else:
                return  # uzoq vaqtdan beri to'lanmagan (muammoli qarz)
            later = day_offset
            for amount in parts:
                later = max(0, later - rnd.randint(3, 20))
                if amount > 0:
                    DebtPayment.objects.create(sale=sale, amount=amount, created_by=user, created_at=moment(later))

        def distribute(day_offset, variants_list):
            """Asosiy ombordan do'konlarga bir qismini ko'chirish."""
            for target, share in ((store2, 0.35), (store3, 0.2)):
                rows = [
                    {"variant": v, "quantity": int(stock[(v.id, main.id)] * share)}
                    for v in variants_list
                    if int(stock[(v.id, main.id)] * share)
                ]
                if not rows:
                    continue
                create_transfer(shop=shop, source=main, target=target, items=rows, user=user,
                                note="Do'konlarga taqsimlash", created_at=moment(day_offset, 9))
                for r in rows:
                    stock[(r["variant"].id, main.id)] -= r["quantity"]
                    stock[(r["variant"].id, target.id)] += r["quantity"]

        # 1) Boshlang'ich kirimlar: yozgi va butun yillik tovarlar 4 oy oldin,
        #    kuzgi tovarlar sentyabr boshida, qishkilar oktyabrda.
        arrival = {"all": HISTORY_DAYS, "summer": HISTORY_DAYS, "spring": HISTORY_DAYS, "autumn": 50, "winter": 45}
        batches = defaultdict(list)
        for product, variants, kind in products:
            first_day = arrival[product.season] - rnd.randint(0, 6)
            Product.objects.filter(pk=product.pk).update(created_at=moment(first_day, 8))
            lo, hi = STOCK[kind]
            batches[first_day] += [
                {"variant": v, "quantity": rnd.randint(lo, hi), "unit_cost": product.cost_price} for v in variants
            ]

        # 2) Kunma-kun: kirim, taqsimlash, haftalik to'ldirish va savdo
        weights = {main.id: 0.45, store2.id: 0.35, store3.id: 0.2}
        by_id = {w.id: w for w in stores}
        for offset in range(HISTORY_DAYS + 6, -1, -1):
            day = today - timedelta(days=offset)
            if offset in batches:
                receive(offset, batches[offset])
                distribute(offset, [r["variant"] for r in batches[offset]])

            # Tez sotiladiganlarni to'ldirish (oxirgi 12 kunda yo'q, shunda "kam qolgan" ko'rinadi).
            if offset % 7 == 3 and offset > 12:
                rows = []
                for product, variants, kind in products:
                    if kind not in ("hot", "normal") or season_factor(product.season, day.month) < 0.5:
                        continue
                    for v in variants:
                        if sum(stock[(v.id, w.id)] for w in stores) <= 3:
                            rows.append({"variant": v, "quantity": rnd.randint(6, 10), "unit_cost": product.cost_price})
                receive(offset, rows)
                distribute(offset, [r["variant"] for r in rows])

            weekend = day.weekday() >= 5
            basket = []
            for product, variants, kind in products:
                p = DEMAND[kind] * season_factor(product.season, day.month) * (1.3 if weekend else 1.0)
                p = p / len(variants)
                basket += [(product, v) for v in variants if rnd.random() < p]
            rnd.shuffle(basket)

            while basket:
                size = min(rnd.choice([1, 1, 1, 2, 2, 3]), len(basket))
                chunk, basket = basket[:size], basket[size:]
                wh_id = rnd.choices(list(weights), weights=list(weights.values()))[0]
                items = []
                for _, v in chunk:
                    if stock[(v.id, wh_id)] > 0:
                        stock[(v.id, wh_id)] -= 1
                        items.append({"variant": v, "quantity": 1})
                if not items:
                    continue
                payment = rnd.choices(["cash", "card", "online", "credit"], weights=[45, 30, 17, 8])[0]
                if payment == "credit":
                    # nasiyani ko'pincha doimiy mijozlar oladi
                    customer = rnd.choice(REGULARS if rnd.random() < 0.7 else CUSTOMERS)
                elif rnd.random() < 0.3:
                    # oddiy savdolarning bir qismida ham mijoz yozilgan (doimiy mijozlar)
                    customer = rnd.choice(REGULARS if rnd.random() < 0.6 else CUSTOMERS)
                else:
                    customer = ("", "")
                subtotal = sum(i["variant"].product.final_price for i in items)
                discount = (subtotal // 20 // 1000) * 1000 if rnd.random() < 0.15 else 0
                sale = create_sale(
                    shop=shop, warehouse=by_id[wh_id], items=items, user=user, payment=payment, discount=discount,
                    customer_name=customer[0], customer_phone=customer[1], created_at=moment(offset),
                )
                if payment == "credit":
                    pay_debt(sale, offset)

        # 3) Bahorgi sekin tovarlarga avvaldan chegirma qo'yilgan
        for product, _, kind in products:
            if kind == "slow" and product.season == "spring":
                Product.objects.filter(pk=product.pk).update(discount_percent=15)

        db_total = sum(Stock.objects.filter(warehouse__shop=shop).values_list("quantity", flat=True))
        if db_total != sum(stock.values()):
            raise RuntimeError("Demo qoldig'i mos kelmadi")

        self.stdout.write(self.style.SUCCESS(
            f"Tayyor: {len(products)} tovar, {Variant.objects.filter(product__shop=shop).count()} variant, "
            f"{Sale.objects.filter(shop=shop).count()} savdo, jami qoldiq {db_total} dona.\n"
            f"Kirish: {DEMO_PHONE} / {DEMO_PASSWORD}"
        ))
