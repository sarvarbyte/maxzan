"""Bosh sahifa, astatka va hisobotlar uchun hisob-kitoblar.

Astatka qoidasi (Sozlamalarda o'zgartiriladi):
- Mavsumi kelayotgan tovar (keyingi 2 oyda boshlanadi) xavfli emas, faqat "Kuzatish".
- Mavsumi o'tgan va qoldig'i bor tovar: "Yuqori xavf".
- Qolganlari oxirgi savdodan beri o'tgan kun bo'yicha: medium..high kun "O'rtacha", high+ "Yuqori".
"""

from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

from django.db.models import Count, F, IntegerField, OuterRef, Subquery, Sum
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone

from inventory.models import Product, Stock, StockMovement, Variant, Warehouse
from sales.models import Sale, SaleItem

SEASON_LABELS = {"winter": "Qish", "spring": "Bahor", "summer": "Yoz", "autumn": "Kuz", "all": "Butun yil"}
SEASON_ORDER = ["winter", "spring", "summer", "autumn"]


# ---------------------------------------------------------------- mavsumlar

def current_season(shop, today: date) -> str | None:
    for season, months in shop.season_months.items():
        if today.month in months:
            return season
    return None


def season_state(shop, season: str, today: date) -> str:
    """'all' | 'in' (hozir mavsumi) | 'upcoming' (2 oy ichida boshlanadi) | 'past'."""
    if season == "all":
        return "all"
    months = shop.season_months.get(season, [])
    if today.month in months:
        return "in"
    upcoming = {((today.month - 1 + k) % 12) + 1 for k in (1, 2)}
    if upcoming & set(months):
        return "upcoming"
    return "past"


def next_season(shop, today: date) -> str | None:
    for k in range(1, 13):
        month = ((today.month - 1 + k) % 12) + 1
        for season, months in shop.season_months.items():
            if month in months and season != current_season(shop, today):
                return season
    return None


# ---------------------------------------------------------------- astatka

@dataclass
class StaleItem:
    product: Product
    quantity: int
    value: int  # tannarx bo'yicha
    days: int
    last_sale: datetime | None
    level: str  # high | medium | watch
    season_state: str
    sold_30: int
    action: str | None  # discount | transfer | promo | None
    action_label: str
    discount: int
    reasons: list[str] = field(default_factory=list)

    @property
    def expected_return(self) -> int:
        return self.quantity * self.product.sale_price * (100 - self.discount) // 100


def _stock_subquery(warehouse=None):
    qs = Stock.objects.filter(variant__product=OuterRef("pk"))
    if warehouse:
        qs = qs.filter(warehouse=warehouse)
    return Subquery(
        qs.values("variant__product").annotate(s=Sum("quantity")).values("s"), output_field=IntegerField()
    )


def product_activity(shop, warehouse=None):
    """Har bir faol tovar uchun qoldiq, oxirgi savdo, birinchi kirim va 30 kunlik savdo."""
    now = timezone.now()
    sales = SaleItem.objects.filter(variant__product=OuterRef("pk"))
    if warehouse:
        sales = sales.filter(sale__warehouse=warehouse)
    last_sale = sales.order_by("-sale__created_at").values("sale__created_at")[:1]
    sold_30 = (
        sales.filter(sale__created_at__gte=now - timedelta(days=30))
        .values("variant__product")
        .annotate(s=Sum("quantity"))
        .values("s")
    )
    first_in = (
        StockMovement.objects.filter(variant__product=OuterRef("pk"), kind=StockMovement.Kind.RECEIPT)
        .order_by("created_at")
        .values("created_at")[:1]
    )
    return (
        Product.objects.filter(shop=shop, is_active=True)
        .select_related("category")
        .annotate(
            qty=Coalesce(_stock_subquery(warehouse), 0),
            last_sale=Subquery(last_sale),
            first_in=Subquery(first_in),
            sold_30=Coalesce(Subquery(sold_30, output_field=IntegerField()), 0),
        )
    )


def stale_items(shop, warehouse=None, today: date | None = None) -> list[StaleItem]:
    now = timezone.now()
    today = today or timezone.localdate()
    multi_wh = Warehouse.objects.filter(shop=shop).count() > 1
    items: list[StaleItem] = []

    for p in product_activity(shop, warehouse).filter(qty__gt=0):
        since = p.last_sale or p.first_in or p.created_at
        days = max((now - since).days, 0)
        state = season_state(shop, p.season, today)
        season_name = SEASON_LABELS.get(p.season, "")

        if state == "upcoming":
            if days < shop.stale_medium_days:
                continue
            level = "watch"
        elif state == "past":
            level = "high"
        elif days >= shop.stale_high_days:
            level = "high"
        elif days >= shop.stale_medium_days:
            level = "medium"
        else:
            continue

        reasons = [
            f"Oxirgi savdo: {days} kun oldin" if p.last_sale else f"Kirimdan beri sotilmagan: {days} kun",
        ]
        if state == "past":
            reasons.append(f"{season_name} mavsumi tugagan")
        elif state == "upcoming":
            reasons.append(f"{season_name} mavsumi yaqinlashmoqda, sotuv oshishi kutiladi")
        if p.sold_30:
            reasons.append(f"So'nggi 30 kunda {p.sold_30} dona sotilgan")

        if level == "watch":
            action, label, discount = None, "Mavsum boshlanmoqda", 0
        elif level == "high":
            discount = 30 if state == "past" and days >= shop.stale_high_days else 20
            action, label = "discount", f"Chegirma {discount}%"
        elif multi_wh:
            action, label, discount = "transfer", "Ko'chirish", 0
        else:
            action, label, discount = "promo", "Aksiya 10%", 10

        items.append(
            StaleItem(
                product=p, quantity=p.qty, value=p.qty * p.cost_price, days=days, last_sale=p.last_sale,
                level=level, season_state=state, sold_30=p.sold_30, action=action, action_label=label,
                discount=discount, reasons=reasons,
            )
        )

    rank = {"high": 0, "medium": 1, "watch": 2}
    items.sort(key=lambda i: (rank[i.level], -i.value))
    return items


def serialize_stale(item: StaleItem) -> dict:
    p = item.product
    return {
        "product": p.id,
        "name": p.name,
        "sku": p.sku,
        "category": p.category.name if p.category else None,
        "season": p.season,
        "season_label": SEASON_LABELS.get(p.season),
        "season_state": item.season_state,
        "quantity": item.quantity,
        "value": item.value,
        "days": item.days,
        "last_sale": item.last_sale,
        "sold_30": item.sold_30,
        "level": item.level,
        "action": item.action,
        "action_label": item.action_label,
        "discount": item.discount,
        "current_discount": p.discount_percent,
        "expected_return": item.expected_return,
        "reasons": item.reasons,
    }


# ---------------------------------------------------------------- savdo raqamlari

def _day_bounds(day: date):
    tz = timezone.get_current_timezone()
    start = timezone.make_aware(datetime.combine(day, time.min), tz)
    return start, start + timedelta(days=1)


def sales_totals(shop, start, end, warehouse=None) -> dict:
    sales = Sale.objects.filter(shop=shop, created_at__gte=start, created_at__lt=end)
    items = SaleItem.objects.filter(sale__in=sales)
    if warehouse:
        sales = sales.filter(warehouse=warehouse)
        items = items.filter(sale__warehouse=warehouse)
    agg = items.aggregate(
        gross=Coalesce(Sum(F("quantity") * F("unit_price")), 0),
        cost=Coalesce(Sum(F("quantity") * F("unit_cost")), 0),
        units=Coalesce(Sum("quantity"), 0),
    )
    discount = sales.aggregate(d=Coalesce(Sum("discount"), 0))["d"]
    count = sales.count()
    revenue = agg["gross"] - discount
    return {
        "revenue": revenue,
        "profit": revenue - agg["cost"],
        "units": agg["units"],
        "checks": count,
        "avg_check": revenue // count if count else 0,
        "missing_cost": items.filter(unit_cost=0).values("variant__product").distinct().count(),
    }


def pct_change(current: int, previous: int) -> int | None:
    """Foizdagi o'zgarish; oldingi davr 0 bo'lsa solishtirib bo'lmaydi (None)."""
    if not previous:
        return None
    return round((current - previous) * 100 / abs(previous))


def series_trend(series: list[dict], key: str = "revenue") -> dict:
    """Butun davr bo'yicha yo'nalish (eng kichik kvadratlar usuli bilan chiziqli trend).

    pct: davr boshidan oxirigacha trend chizig'i necha foizga o'zgargani (o'rtacha qiymatga nisbatan).
    3% dan kam o'zgarish "barqaror" hisoblanadi, shunda bir-ikki tasodifiy kun xulosani buzmaydi.
    """
    ys = [p[key] for p in series]
    n = len(ys)
    if n < 3 or not any(ys):
        return {"direction": "flat", "pct": 0}
    mean_x = (n - 1) / 2
    mean_y = sum(ys) / n
    slope = sum((i - mean_x) * (y - mean_y) for i, y in enumerate(ys)) / sum((i - mean_x) ** 2 for i in range(n))
    pct = round(slope * (n - 1) * 100 / mean_y) if mean_y else 0
    return {"direction": "up" if pct >= 3 else "down" if pct <= -3 else "flat", "pct": pct}


def first_sale_day(shop, warehouse=None) -> date | None:
    qs = Sale.objects.filter(shop=shop)
    if warehouse:
        qs = qs.filter(warehouse=warehouse)
    first = qs.order_by("created_at").values_list("created_at", flat=True).first()
    return timezone.localtime(first).date() if first else None


def compare_periods(shop, start_day: date, end_day: date, warehouse=None) -> dict:
    """Tanlangan davrni xuddi shuncha uzunlikdagi oldingi davr bilan solishtiradi.

    partial=True: oldingi davrning bir qismida hali savdo bo'lmagan (do'kon yangi yoki tarix qisqa),
    shuning uchun foiz o'zgarish haqiqiydan katta chiqadi.
    """
    length = (end_day - start_day).days + 1
    prev_end = start_day - timedelta(days=1)
    prev_start = prev_end - timedelta(days=length - 1)
    first = first_sale_day(shop, warehouse)
    cur = sales_totals(shop, _day_bounds(start_day)[0], _day_bounds(end_day)[1], warehouse)
    prev = sales_totals(shop, _day_bounds(prev_start)[0], _day_bounds(prev_end)[1], warehouse)
    return {
        "days": length,
        "previous_from": prev_start.isoformat(),
        "previous_to": prev_end.isoformat(),
        "previous": prev,
        "partial": bool(first and first > prev_start),
        "change": {k: pct_change(cur[k], prev[k]) for k in ("revenue", "profit", "units", "checks", "avg_check")},
    }


def daily_series(shop, start_day: date, end_day: date, warehouse=None) -> list[dict]:
    start, _ = _day_bounds(start_day)
    _, end = _day_bounds(end_day)
    items = SaleItem.objects.filter(sale__shop=shop, sale__created_at__gte=start, sale__created_at__lt=end)
    sales = Sale.objects.filter(shop=shop, created_at__gte=start, created_at__lt=end)
    if warehouse:
        items = items.filter(sale__warehouse=warehouse)
        sales = sales.filter(warehouse=warehouse)
    by_day = {
        r["d"]: r
        for r in items.annotate(d=TruncDate("sale__created_at"))
        .values("d")
        .annotate(gross=Sum(F("quantity") * F("unit_price")), cost=Sum(F("quantity") * F("unit_cost")))
    }
    disc = {
        r["d"]: r["s"]
        for r in sales.annotate(d=TruncDate("created_at")).values("d").annotate(s=Sum("discount"))
    }
    out = []
    day = start_day
    while day <= end_day:
        r = by_day.get(day, {})
        revenue = (r.get("gross") or 0) - (disc.get(day) or 0)
        out.append({"date": day.isoformat(), "revenue": revenue, "profit": revenue - (r.get("cost") or 0)})
        day += timedelta(days=1)
    return out


def product_sales_series(product, days: int, warehouse=None) -> dict:
    today = timezone.localdate()
    start, _ = _day_bounds(today - timedelta(days=days - 1))
    items = SaleItem.objects.filter(variant__product=product, sale__created_at__gte=start)
    if warehouse:
        items = items.filter(sale__warehouse=warehouse)
    by_day = dict(
        items.annotate(d=TruncDate("sale__created_at")).values("d").annotate(n=Sum("quantity")).values_list("d", "n")
    )
    series = [
        {"date": (today - timedelta(days=k)).isoformat(), "units": by_day.get(today - timedelta(days=k), 0)}
        for k in range(days - 1, -1, -1)
    ]
    return {"days": days, "units": sum(r["units"] for r in series), "series": series}


# ---------------------------------------------------------------- bosh sahifa

def low_stock(shop, warehouse=None, limit=4):
    """Kam qolgan va so'nggi 30 kunda sotilayotgan variantlar (buyurtma kerak)."""
    now = timezone.now()
    stock = Stock.objects.filter(variant=OuterRef("pk"))
    sold = SaleItem.objects.filter(variant=OuterRef("pk"), sale__created_at__gte=now - timedelta(days=30))
    if warehouse:
        stock = stock.filter(warehouse=warehouse)
        sold = sold.filter(sale__warehouse=warehouse)
    qs = (
        Variant.objects.filter(product__shop=shop, product__is_active=True)
        .select_related("product")
        .annotate(
            qty=Coalesce(Subquery(stock.values("variant").annotate(s=Sum("quantity")).values("s"),
                                  output_field=IntegerField()), 0),
            sold_30=Coalesce(Subquery(sold.values("variant").annotate(s=Sum("quantity")).values("s"),
                                      output_field=IntegerField()), 0),
        )
        .filter(qty__lte=shop.low_stock_threshold, sold_30__gt=0)
        .order_by("qty", "-sold_30")
    )
    total = qs.count()
    rows = [
        {
            "variant": v.id,
            "product": v.product_id,
            "name": v.product.name,
            "variant_label": " · ".join(x for x in (v.color, v.size) if x),
            "quantity": v.qty,
            "sold_30": v.sold_30,
        }
        for v in qs[:limit]
    ]
    return total, rows


def warehouse_stats(shop):
    out = []
    for wh in Warehouse.objects.filter(shop=shop):
        stocks = Stock.objects.filter(warehouse=wh, variant__product__is_active=True)
        agg = stocks.aggregate(
            units=Coalesce(Sum("quantity"), 0),
            value=Coalesce(Sum(F("quantity") * F("variant__product__cost_price")), 0),
        )
        low, _ = low_stock(shop, wh, limit=0)
        out.append({"id": wh.id, "name": wh.name, "is_default": wh.is_default, **agg, "low": low})
    return out


def dashboard(shop, warehouse=None, days=14) -> dict:
    today = timezone.localdate()
    t_start, t_end = _day_bounds(today)
    y_start, _ = _day_bounds(today - timedelta(days=1))
    today_totals = sales_totals(shop, t_start, t_end, warehouse)
    yesterday = sales_totals(shop, y_start, t_start, warehouse)

    stocks = Stock.objects.filter(warehouse__shop=shop, variant__product__is_active=True)
    if warehouse:
        stocks = stocks.filter(warehouse=warehouse)
    inventory = stocks.aggregate(
        units=Coalesce(Sum("quantity"), 0),
        value=Coalesce(Sum(F("quantity") * F("variant__product__cost_price")), 0),
    )
    models_in_stock = stocks.filter(quantity__gt=0).values("variant__product").distinct().count()

    stale = stale_items(shop, warehouse, today)
    risky = [s for s in stale if s.level != "watch"]
    low_total, low_rows = low_stock(shop, warehouse)

    season = current_season(shop, today)
    upcoming = next_season(shop, today)
    past_value = sum(s.value for s in stale if s.season_state == "past")
    past_names = sorted({SEASON_LABELS[s.product.season] for s in stale if s.season_state == "past"})

    from sales.services import credit_sales  # aylanma importdan qochish uchun shu yerda

    open_debts = credit_sales(shop).filter(remaining__gt=0)
    credit_count = open_debts.values("customer_name", "customer_phone").distinct().count()
    credit_total = sum(d.remaining for d in open_debts)

    attention = []
    if low_total:
        attention.append({"kind": "low", "text": f"{low_total} ta variant tugayapti", "link": "/tovarlar?status=low",
                          "action": "Buyurtma berish"})
    top = next((s for s in risky if s.action == "discount"), None)
    if top:
        attention.append({"kind": "stale", "text": f"{top.product.name} {top.days} kun sotilmadi",
                          "link": f"/astatka?product={top.product.id}", "action": "Chegirma qilish"})
    if credit_count:
        attention.append({"kind": "credit",
                          "text": f"{credit_count} mijozda {credit_total:,} so'm nasiya".replace(",", " "),
                          "link": "/nasiya", "action": "Ko'rish"})

    change = None
    if yesterday["revenue"]:
        change = round((today_totals["revenue"] - yesterday["revenue"]) * 100 / yesterday["revenue"])

    return {
        "today": {**today_totals, "revenue_change": change},
        "inventory": {**inventory, "models": models_in_stock},
        "stale": {"count": len(risky), "value": sum(s.value for s in risky),
                  "watch": len(stale) - len(risky), "top": [serialize_stale(s) for s in stale[:5]]},
        "low_stock": {"count": low_total, "items": low_rows},
        "attention": attention,
        "series": (series := daily_series(shop, today - timedelta(days=days - 1), today, warehouse)),
        # Bugungi (tugamagan) kun trendni pastga tortmasin
        "series_trend": series_trend(series[:-1]),
        # Bugun hali tugamagan: solishtirish so'nggi to'liq kunlar bo'yicha (aks holda doim "kamaygan" chiqadi)
        "series_compare": compare_periods(shop, today - timedelta(days=days), today - timedelta(days=1), warehouse),
        "warehouses": warehouse_stats(shop),
        "credit": {"customers": credit_count, "total": credit_total},
        "season": {
            "current": season, "current_label": SEASON_LABELS.get(season),
            "next": upcoming, "next_label": SEASON_LABELS.get(upcoming),
            "past_value": past_value, "past_labels": past_names,
        },
        "missing_cost_products": Product.objects.filter(shop=shop, is_active=True, cost_price=0).count(),
        "categories": category_revenue(shop, t_end - timedelta(days=30), t_end, warehouse),
    }


def category_revenue(shop, start, end, warehouse=None) -> list[dict]:
    items = SaleItem.objects.filter(sale__shop=shop, sale__created_at__gte=start, sale__created_at__lt=end)
    if warehouse:
        items = items.filter(sale__warehouse=warehouse)
    return [
        {"name": r["variant__product__category__name"] or "Kategoriyasiz", "revenue": r["revenue"]}
        for r in items.values("variant__product__category__name")
        .annotate(revenue=Sum(F("quantity") * F("unit_price")))
        .order_by("-revenue")
    ]


# ---------------------------------------------------------------- hisobotlar

def report(shop, start_day: date, end_day: date, warehouse=None) -> dict:
    start, _ = _day_bounds(start_day)
    _, end = _day_bounds(end_day)
    totals = sales_totals(shop, start, end, warehouse)
    items = SaleItem.objects.filter(sale__shop=shop, sale__created_at__gte=start, sale__created_at__lt=end)
    if warehouse:
        items = items.filter(sale__warehouse=warehouse)

    by_product = (
        items.values("variant__product", "variant__product__name", "variant__product__sku")
        .annotate(units=Sum("quantity"), revenue=Sum(F("quantity") * F("unit_price")))
        .order_by("-units")
    )
    top = [
        {"product": r["variant__product"], "name": r["variant__product__name"], "sku": r["variant__product__sku"],
         "units": r["units"], "revenue": r["revenue"]}
        for r in by_product[:5]
    ]
    sold_ids = {r["variant__product"]: r["units"] for r in by_product}
    worst = sorted(
        (p for p in product_activity(shop, warehouse).filter(qty__gt=0)),
        key=lambda p: (sold_ids.get(p.id, 0), -p.qty * p.cost_price),
    )[:5]
    bottom = [
        {"product": p.id, "name": p.name, "sku": p.sku, "units": sold_ids.get(p.id, 0), "stock": p.qty}
        for p in worst
    ]
    categories = category_revenue(shop, start, end, warehouse)
    payments = [
        {"payment": r["payment"], "label": Sale.Payment(r["payment"]).label, "count": r["n"]}
        for r in Sale.objects.filter(shop=shop, created_at__gte=start, created_at__lt=end)
        .values("payment").annotate(n=Count("id")).order_by("-n")
    ]
    return {
        "from": start_day.isoformat(),
        "to": end_day.isoformat(),
        "totals": totals,
        "compare": compare_periods(shop, start_day, end_day, warehouse),
        "series": (series := daily_series(shop, start_day, end_day, warehouse)),
        "trend": series_trend(series[:-1] if end_day == timezone.localdate() else series),
        "top": top,
        "bottom": bottom,
        "categories": categories,
        "payments": payments,
    }

