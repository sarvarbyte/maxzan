"""Maslahat tizimi: raqamlar bazadan hisoblanadi, AI faqat ularni tushuntiradi va tavsiya qiladi.

Har bir funksiya AI ishlamasa ham natija qaytaradi (qoidaga asoslangan zaxira).
"""

import logging
import math
import re
import threading
from datetime import timedelta

from django.conf import settings
from django.db import close_old_connections
from django.db.models import IntegerField, OuterRef, Subquery, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from accounts.models import Shop
from insights import analytics
from inventory.models import Category, Stock, Variant, Warehouse
from sales.models import SaleItem

from . import llm
from .models import Advice, AdviceRun

log = logging.getLogger(__name__)

SYSTEM_UZ = (
    "Sen Maxzan tizimidagi do'kon maslahatchisisan. O'zbekistondagi kichik kiyim, oyoq kiyim va sumka "
    "do'koni egasiga yordam berasan. Faqat o'zbek tilida, lotin yozuvida, sodda va aniq yoz. "
    "Faqat berilgan raqamlarga tayan, raqam to'qima. Pul miqdorini so'mda yoz. "
    "Atamalar: 'tushum' (daromad emas), 'foyda', 'qoldiq', 'chek', 'dona'. "
    "Markdown (**, #), emoji va jadval ishlatma; ro'yxat kerak bo'lsa har qatorni '- ' bilan boshla."
)


def _clean(text: str) -> str:
    """Model baribir markdown yoki raqamlash qo'shsa, tozalaymiz."""
    text = text.replace("**", "").replace("__", "")
    text = re.sub(r"^\s*#+\s*", "", text, flags=re.M)
    return re.sub(r"^\s*\d+[.)]\s+", "", text.strip()) if "\n" not in text.strip() else text.strip()


RISK_UZ = {"high": "yuqori", "medium": "o'rtacha", "watch": "kuzatish"}
LEAD_DAYS = 14  # yetkazib beruvchidan tovar kelish muddati (taxminiy)
COVER_DAYS = 30  # buyurtma qancha kunga yetishi kerak


# --------------------------------------------------------------------------- buyurtma prognozi

def reorder_plan(shop, warehouse=None, limit=40) -> list[dict]:
    """So'nggi 28 kunlik sotuv tezligi bo'yicha qaysi variant qachon tugashi va nechta olish kerakligi."""
    since = timezone.now() - timedelta(days=28)
    stock = Stock.objects.filter(variant=OuterRef("pk"))
    sold = SaleItem.objects.filter(variant=OuterRef("pk"), sale__created_at__gte=since)
    if warehouse:
        stock = stock.filter(warehouse=warehouse)
        sold = sold.filter(sale__warehouse=warehouse)
    variants = (
        Variant.objects.filter(product__shop=shop, product__is_active=True)
        .select_related("product")
        .annotate(
            qty=Coalesce(Subquery(stock.values("variant").annotate(s=Sum("quantity")).values("s"), output_field=IntegerField()), 0),
            sold=Coalesce(Subquery(sold.values("variant").annotate(s=Sum("quantity")).values("s"), output_field=IntegerField()), 0),
        )
        .filter(sold__gte=3)
    )
    rows = []
    for v in variants:
        per_day = v.sold / 28
        days_left = v.qty / per_day if per_day else None
        if days_left is None or days_left > LEAD_DAYS + 7:
            continue
        need = max(math.ceil(per_day * (LEAD_DAYS + COVER_DAYS) - v.qty), 0)
        if not need:
            continue
        rows.append(
            {
                "variant": v.id,
                "product": v.product_id,
                "name": v.product.name,
                "sku": v.product.sku,
                "variant_label": " · ".join(x for x in (v.color, v.size) if x),
                "quantity": v.qty,
                "sold_28": v.sold,
                "per_day": round(per_day, 2),
                "days_left": round(days_left, 1),
                "order_qty": need,
                "cost": need * v.product.cost_price,
                "urgent": days_left <= LEAD_DAYS,
            }
        )
    rows.sort(key=lambda r: (r["days_left"], -r["sold_28"]))
    return rows[:limit]


def _reorder_rule_summary(plan: list[dict]) -> str:
    if not plan:
        return "Hozircha shoshilinch buyurtma kerak emas: sotilayotgan tovarlar kamida 3 haftaga yetadi."
    urgent = [r for r in plan if r["urgent"]]
    total = sum(r["cost"] for r in plan)
    first = ", ".join(f"{r['name']} ({r['variant_label'] or 'yagona'})" for r in plan[:3])
    total_text = f"{total:,}".replace(",", " ")
    return (
        f"{len(plan)} ta variantga buyurtma kerak, shundan {len(urgent)} tasi {LEAD_DAYS} kun ichida tugaydi. "
        f"Birinchi navbatda: {first}. Taxminiy xarid summasi: {total_text} so'm."
    )


# --------------------------------------------------------------------------- astatka

def _stale_facts(shop, items) -> list[dict]:
    """AI'ga yuboriladigan qisqa faktlar: har tovar bo'yicha do'konlardagi qoldiq va 60 kunlik sotuv."""
    since = timezone.now() - timedelta(days=60)
    warehouses = {w.id: w.name for w in Warehouse.objects.filter(shop=shop)}
    facts = []
    for i in items:
        p = i.product
        stock = dict(
            Stock.objects.filter(variant__product=p).values("warehouse").annotate(s=Sum("quantity")).values_list("warehouse", "s")
        )
        sold = dict(
            SaleItem.objects.filter(variant__product=p, sale__created_at__gte=since)
            .values("sale__warehouse").annotate(s=Sum("quantity")).values_list("sale__warehouse", "s")
        )
        facts.append(
            {
                "id": p.id,
                "nom": p.name,
                "kategoriya": p.category.name if p.category else "",
                "mavsum": analytics.SEASON_LABELS.get(p.season),
                "mavsum_holati": {"past": "o'tgan", "upcoming": "yaqinlashmoqda", "in": "hozir", "all": "butun yil"}[i.season_state],
                "sotilmagan_kun": i.days,
                "qoldiq": i.quantity,
                "qiymat_tannarx": i.value,
                "narx": p.sale_price,
                "hozirgi_chegirma": p.discount_percent,
                "dokonlar": [
                    {"nom": warehouses[w], "qoldiq": stock.get(w, 0), "sotuv_60_kun": sold.get(w, 0)} for w in warehouses
                ],
            }
        )
    return facts


ACTIONS = {"discount", "transfer", "promo", "hold", "return"}


def refresh_stale_advice(shop) -> AdviceRun:
    items = [i for i in analytics.stale_items(shop) if i.level != "watch"][:12]
    run, _ = AdviceRun.objects.get_or_create(shop=shop, kind="stale")
    if not items:
        run.ok, run.provider, run.error = True, "", ""
        run.save()
        return run
    facts = _stale_facts(shop, items)
    prompt = (
        "Quyidagi tovarlar uzoq sotilmayapti. Har biri uchun bitta eng foydali amalni tanla: "
        "discount (chegirma, 5-50%), transfer (ko'proq sotilayotgan do'konga ko'chirish), promo (aksiya/to'plam), "
        "hold (kutish, mavsumi yaqin bo'lsa), return (yetkazib beruvchiga qaytarish). "
        "Do'konlar bo'yicha sotuvga qara: boshqa do'konda shu mavsumda sotuv bo'lsa, transfer yaxshiroq. "
        "Mavsumi o'tgan tovarni ko'chirish foyda bermaydi: unga chegirma yoki keyingi mavsumgacha saqlash (hold) tavsiya qil. "
        "Hech qayerda sotilmayotgan, mavsumsiz tovarga katta chegirma, aksiya yoki qaytarish mos. "
        "Har bir tovarga 1-2 gaplik sabab yoz (raqam bilan). Javob faqat JSON: "
        '{"items":[{"id":<son>,"action":"discount|transfer|promo|hold|return","discount":<son>,'
        '"target":"<do\'kon nomi yoki bo\'sh>","text":"<sabab va tavsiya>"}]}\n\n'
        f"Tovarlar: {facts}"
    )
    try:
        data, result = llm.complete_json(
            [{"role": "system", "content": SYSTEM_UZ}, {"role": "user", "content": prompt}], max_tokens=1600
        )
    except llm.AIUnavailable as exc:
        run.ok, run.error = False, str(exc)[:500]
        run.save()
        return run

    valid_ids = {i.product.id for i in items}
    saved = 0
    for row in data.get("items", []):
        try:
            pid = int(row.get("id"))
        except (TypeError, ValueError):
            continue
        action = str(row.get("action", "")).lower()
        text = _clean(str(row.get("text", "")))
        if pid not in valid_ids or action not in ACTIONS or not text:
            continue
        discount = max(0, min(int(row.get("discount") or 0), 50)) if action == "discount" else 0
        Advice.objects.update_or_create(
            shop=shop, kind=Advice.Kind.STALE, product_id=pid,
            defaults={"action": action, "discount": discount, "target": str(row.get("target") or "")[:120],
                      "text": text[:600], "provider": result.provider},
        )
        saved += 1
    run.ok, run.provider, run.error = saved > 0, result.provider, "" if saved else "AI javobida yaroqli tavsiya yo'q"
    run.save()
    return run


def refresh_reorder_summary(shop) -> AdviceRun:
    plan = reorder_plan(shop, limit=12)
    run, _ = AdviceRun.objects.get_or_create(shop=shop, kind="reorder")
    if not plan:
        run.ok, run.provider, run.summary, run.error = True, "rule", _reorder_rule_summary(plan), ""
        run.save()
        return run
    facts = [
        {k: r[k] for k in ("name", "variant_label", "quantity", "per_day", "days_left", "order_qty", "cost")} for r in plan
    ]
    prompt = (
        f"Yetkazib berish taxminan {LEAD_DAYS} kun. Quyidagi variantlar tez orada tugaydi (kunlik sotuv, necha kunga "
        "yetadi, tavsiya etilgan buyurtma soni). Do'kon egasi uchun 3-4 gapli buyurtma rejasini yoz: nimani birinchi "
        "olish kerak, jami taxminiy summa, nimaga e'tibor berish kerak. Ro'yxatni takrorlama.\n\n"
        f"Ma'lumot: {facts}"
    )
    try:
        result = llm.complete([{"role": "system", "content": SYSTEM_UZ}, {"role": "user", "content": prompt}], max_tokens=400)
        run.ok, run.provider, run.summary, run.error = True, result.provider, _clean(result.text)[:1500], ""
    except llm.AIUnavailable as exc:
        run.ok, run.provider, run.summary, run.error = False, "rule", _reorder_rule_summary(plan), str(exc)[:500]
    run.save()
    return run


def refresh(shop, force=False) -> bool:
    """Tavsiyalar eskirgan bo'lsa yangilaydi. True: yangilandi."""
    if not force:
        last = AdviceRun.objects.filter(shop=shop, kind="stale").values_list("finished_at", flat=True).first()
        if last and timezone.now() - last < timedelta(hours=settings.AI_REFRESH_HOURS):
            return False
    refresh_stale_advice(shop)
    refresh_reorder_summary(shop)
    return True


_running: set[int] = set()
_lock = threading.Lock()


def refresh_in_background(shop_id: int, force=False) -> bool:
    """So'rovni kuttirmasdan fonda yangilaydi. Bir do'kon uchun bir vaqtda bitta yangilash."""
    if not llm.configured_providers():
        return False
    with _lock:
        if shop_id in _running:
            return False
        _running.add(shop_id)

    threaded = getattr(settings, "AI_BACKGROUND", True)

    def work():
        try:
            if threaded:
                close_old_connections()
            refresh(Shop.objects.get(pk=shop_id), force=force)
        except Exception:  # fon jarayoni hech qachon ilovani yiqitmasin
            log.exception("Tavsiyalarni yangilashda xato")
        finally:
            if threaded:  # thread o'z DB ulanishini yopadi
                close_old_connections()
            with _lock:
                _running.discard(shop_id)

    if threaded:
        threading.Thread(target=work, daemon=True).start()
    else:
        work()
    return True


# --------------------------------------------------------------------------- tovarni tez qo'shish

KEYWORDS = [
    # (so'zlar, kategoriya, mavsum, o'lcham to'plami)
    (("kurtka", "palto", "dublyonka", "pufak", "qishki", "jun", "sharf", "shapka", "qo'lqop", "ugg"), None, "winter", None),
    (("futbolka", "shorti", "sarafan", "sandal", "shlyopanets", "plyaj", "suzish", "panama", "yozgi", "zig'ir"), None, "summer", None),
    (("plashch", "bahorgi", "soyabon"), None, "spring", None),
    (("trench", "kuzgi", "vodolazka", "bomber", "sviter"), None, "autumn", None),
    (("krossovka", "tufli", "etik", "botinka", "kedi", "shippak", "sandal", "loafer", "mokasin", "baletka"), "Oyoq kiyim", None, "shoes"),
    (("sumka", "ryukzak", "hamyon", "kamar", "portfel", "chamadon", "klatch", "soat", "ko'zoynak", "kepka", "shapka", "sharf"), "Sumka va aksessuar", None, "none"),
    (("shim", "jinsi", "chino"), "Kiyim-kechak", None, "pants"),
    (("ko'ylak", "futbolka", "kurtka", "palto", "hudi", "svitshot", "bluzka", "yubka", "kostyum", "sviter"), "Kiyim-kechak", None, "clothes"),
]
COLORS = ["Oq", "Qora", "Ko'k", "Kulrang", "Qizil", "Jigarrang", "Bej", "Yashil", "Pushti", "Sariq", "Bordo"]


def _rule_product_suggestion(name: str, categories: list[str]) -> dict:
    low = name.lower()
    out = {"category": None, "season": "all", "sizes": None, "colors": [c for c in COLORS if c.lower() in low]}
    for words, cat, season, sizes in KEYWORDS:
        if any(w in low for w in words):
            if cat and not out["category"] and cat in categories:
                out["category"] = cat
            if season and out["season"] == "all":
                out["season"] = season
            if sizes and not out["sizes"]:
                out["sizes"] = sizes
    return out


def suggest_product(shop, name: str) -> dict:
    categories = list(Category.objects.filter(shop=shop).values_list("name", flat=True))
    rule = _rule_product_suggestion(name, categories)
    prompt = (
        f"Tovar nomi: \"{name}\". Do'kondagi kategoriyalar: {categories}. "
        "Shu tovar uchun mos kategoriyani (ro'yxatdan), mavsumni (all, winter, spring, summer, autumn), "
        "o'lcham turini (clothes, shoes, pants, none) va odatda sotiladigan 2-4 rangni (o'zbekcha) tanla. "
        'Javob faqat JSON: {"category":"...","season":"...","sizes":"...","colors":["..."],"note":"<1 gap>"}'
    )
    try:
        data, result = llm.complete_json(
            [{"role": "system", "content": SYSTEM_UZ}, {"role": "user", "content": prompt}], max_tokens=250
        )
    except llm.AIUnavailable:
        return {**rule, "note": "", "source": "rule"}
    season = data.get("season") if data.get("season") in {"all", "winter", "spring", "summer", "autumn"} else rule["season"]
    sizes = data.get("sizes") if data.get("sizes") in {"clothes", "shoes", "pants", "none"} else rule["sizes"]
    category = data.get("category") if data.get("category") in categories else rule["category"]
    colors = [str(c)[:30].strip().capitalize() for c in (data.get("colors") or []) if isinstance(c, str) and c.strip()][:4] or rule["colors"]
    return {"category": category, "season": season, "sizes": sizes, "colors": colors,
            "note": str(data.get("note") or "")[:200], "source": result.provider}


# --------------------------------------------------------------------------- savol-javob

def _snapshot(shop) -> dict:
    """Savolga javob berish uchun qisqa holat: faqat tayyor raqamlar."""
    today = timezone.localdate()
    dash = analytics.dashboard(shop)
    month = analytics.report(shop, today - timedelta(days=29), today)
    return {
        "bugun": dash["today"],
        "ombor": dash["inventory"],
        "astatka": {"soni": dash["stale"]["count"], "qiymat": dash["stale"]["value"],
                    "eng_xavfli": [{"nom": s["name"], "sotilmagan_kun": s["days"], "qoldiq": s["quantity"],
                                    "qiymat": s["value"], "xavf": RISK_UZ[s["level"]], "qoida_tavsiyasi": s["action_label"]}
                                   for s in dash["stale"]["top"]]},
        "kam_qolgan": dash["low_stock"],
        "dokonlar": dash["warehouses"],
        "oxirgi_30_kun": {
            "jami": month["totals"],
            "eng_kop_sotilgan": month["top"],
            "eng_kam_sotilgan": month["bottom"],
            "kategoriyalar": month["categories"],
            "tolov_turlari": month["payments"],
        },
        "buyurtma_kerak": [{k: r[k] for k in ("name", "variant_label", "quantity", "days_left", "order_qty")}
                           for r in reorder_plan(shop, limit=8)],
        "mavsum": dash["season"],
    }


PAGES_UZ = {
    "/": "Bosh sahifa", "/tovarlar": "Tovarlar", "/kirim": "Kirim", "/savdo": "Savdo", "/ombor": "Ombor",
    "/astatka": "Astatka", "/buyurtma": "Buyurtma rejasi", "/hisobotlar": "Hisobotlar", "/sozlamalar": "Sozlamalar",
}


def ask(shop, question: str, history: list[dict] | None = None, page: str = "") -> dict:
    question = question.strip()[:500]
    context = _snapshot(shop)
    where = PAGES_UZ.get("/" + page.strip("/").split("/")[0] if page.strip("/") else "/", "")
    messages = [
        {"role": "system", "content": SYSTEM_UZ + " Avval 1 gapda asosiy javobni ber, keyin kerak bo'lsa ko'pi bilan "
         "5 qatorlik ro'yxat. Jami 90 so'zdan oshmasin. Uzun hisob-kitob yozma, faqat natijani ayt. "
         "Ma'lumotda yo'q narsani 'bu haqda ma'lumot yo'q' deb ayt."
         + (f" Foydalanuvchi hozir '{where}' oynasida." if where else "")},
        {"role": "system", "content": f"Do'konning hozirgi holati (JSON): {context}"},
    ]
    for h in (history or [])[-6:]:
        if h.get("role") in ("user", "assistant") and isinstance(h.get("content"), str):
            messages.append({"role": h["role"], "content": h["content"][:800]})
    messages.append({"role": "user", "content": question})
    try:
        result = llm.complete(messages, max_tokens=500)
    except llm.AIUnavailable:
        return {
            "answer": "Yordamchi hozir javob bera olmadi (AI xizmatlari band yoki sozlanmagan). "
                      "Asosiy raqamlarni Hisobotlar va Astatka oynalarida ko'rishingiz mumkin.",
            "source": "none",
            "ok": False,
        }
    return {"answer": _clean(result.text), "source": result.provider, "ok": True, "ms": result.ms}
