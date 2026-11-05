"""Obuna tariflari: qaysi tarifda nima ochiq va qanday limitlar bor.

Barcha qoidalar FAQAT shu faylda. Frontend ularni /api/subscription/ orqali oladi,
shuning uchun tarifni o'zgartirish uchun faqat shu yerni tahrirlash kifoya.
"""

TRIAL_DAYS = 14
# Sinov qaysi tarif imkoniyatlari bilan beriladi va tugagach qaysi tarifga tushadi.
TRIAL_PLAN = "pro"
AFTER_TRIAL_PLAN = "start"

# Imkoniyatlar: kalit -> (nomi, qisqa izoh). Tartib taqqoslash jadvalida shunday ko'rinadi.
FEATURES = {
    "dashboard": ("Bosh sahifa", "Bugungi tushum, foyda va asosiy ko'rsatkichlar"),
    "products": ("Tovarlar", "Rang × o'lcham variantlari bilan"),
    "receipts": ("Kirim", "Qo'lda kiritish"),
    "sales": ("Savdo (kassa)", "Naqd, karta, onlayn to'lov"),
    "stock_alerts": ("Astatka", "Oddiy qoldiq ogohlantirishlari"),
    "reports_basic": ("Asosiy hisobotlar", "Bugun va so'nggi 7 kun"),
    "transfers": ("Ombor", "Do'konlararo ko'chirish"),
    "credit": ("Nasiya", "Qarzga savdo va qarzdorlar"),
    "customers": ("Mijozlar", "Mijozlar bazasi"),
    "staff": ("Xodimlar va rollar", "Sotuvchilar va ruxsatlar"),
    "reorder": ("Buyurtma rejasi", "Nimani qancha buyurtma qilish kerak"),
    "seasonal_alerts": ("Mavsumiy xavf", "Mavsumi o'tayotgan tovarlar haqida ogohlantirish"),
    "reports_full": ("To'liq hisobotlar", "Istalgan davr, solishtirish"),
    "reports_export": ("Hisobot eksporti", "PDF yuklab olish"),
    "all_stores": ("Barcha do'konlar", "Hamma do'konlar bitta umumiy ko'rinishda"),
    "assistant": ("Yordamchi", "Do'kon raqamlariga tayangan AI yordamchi"),
    "invoice_photo": ("Nakladnoy rasmidan kirim", "Tez orada"),
    "advanced_forecast": ("Kengaytirilgan prognoz", "AI asosidagi buyurtma tahlili"),
}

# Hali tayyor bo'lmagan imkoniyatlar ("tez orada" belgisi bilan ko'rsatiladi).
COMING_SOON = {"invoice_photo", "customers", "staff"}

_START = ["dashboard", "products", "receipts", "sales", "stock_alerts", "reports_basic"]
_BUSINESS = _START + [
    "transfers", "credit", "customers", "staff", "reorder", "seasonal_alerts", "reports_full", "reports_export",
]
_PRO = _BUSINESS + ["all_stores", "assistant", "invoice_photo", "advanced_forecast"]

# Limitlar: None = cheksiz.
# stores: do'kon va omborlar soni (Warehouse); users: foydalanuvchilar; products: faol tovar modellari.
PLANS = {
    "start": {
        "name": "Start",
        "tagline": "Bitta do'kon uchun",
        "features": _START,
        "limits": {"stores": 2, "users": 2, "products": 300},
        "limit_notes": {"stores": "1 do'kon va 1 ombor"},
    },
    "business": {
        "name": "Biznes",
        "tagline": "Bir nechta do'kon va xodimlar uchun",
        "features": _BUSINESS,
        "limits": {"stores": 3, "users": 10, "products": None},
        "limit_notes": {},
    },
    "pro": {
        "name": "Pro",
        "tagline": "Tarmoq va to'liq tahlil uchun",
        "features": _PRO,
        "limits": {"stores": None, "users": None, "products": None},
        "limit_notes": {},
    },
}
PLAN_ORDER = ["start", "business", "pro"]

LIMIT_LABELS = {"stores": "do'kon", "users": "foydalanuvchi", "products": "model"}

# Asosiy hisobotlarda ruxsat etilgan eng uzun davr (kun).
BASIC_REPORT_DAYS = 7


def plan_features(plan: str) -> set[str]:
    return set(PLANS[plan]["features"])


def plan_limit(plan: str, key: str):
    return PLANS[plan]["limits"][key]


def min_plan_for(feature: str) -> str:
    """Imkoniyat ochiq bo'lgan eng arzon tarif."""
    return next(p for p in PLAN_ORDER if feature in PLANS[p]["features"])


def feature_denied_message(feature: str) -> str:
    plan = PLANS[min_plan_for(feature)]["name"]
    return f"\"{FEATURES[feature][0]}\" imkoniyati {plan} tarifida mavjud. Uni ochish uchun tarifni o'zgartiring."


def limit_message(plan: str, key: str) -> str:
    return (
        f"{PLANS[plan]['name']} tarifida ko'pi bilan {plan_limit(plan, key)} ta {LIMIT_LABELS[key]} bo'ladi. "
        "Yangisini qo'shish uchun tarifni o'zgartiring."
    )


def catalog() -> list[dict]:
    """Taqqoslash jadvali uchun hamma tariflar (frontend shu ro'yxatdan chizadi)."""
    return [
        {
            "key": key,
            "name": PLANS[key]["name"],
            "tagline": PLANS[key]["tagline"],
            "price": None,  # narxlar hali belgilanmagan
            "features": PLANS[key]["features"],
            "limits": PLANS[key]["limits"],
            "limit_notes": PLANS[key]["limit_notes"],
        }
        for key in PLAN_ORDER
    ]


def features_catalog() -> list[dict]:
    return [
        {"key": k, "label": label, "hint": hint, "min_plan": min_plan_for(k), "soon": k in COMING_SOON}
        for k, (label, hint) in FEATURES.items()
    ]
