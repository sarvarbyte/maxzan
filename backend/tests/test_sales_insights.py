from datetime import timedelta

import pytest
from django.utils import timezone

from inventory.models import Product, StockMovement

from .test_inventory import make_product, receive

pytestmark = pytest.mark.django_db


@pytest.fixture
def stocked(client, owner, warehouse_id):
    product = make_product(client)
    receive(client, warehouse_id, [{"variant": v["id"], "quantity": 5, "unit_cost": 120000} for v in product["variants"]])
    return product


def sell(client, warehouse_id, items, **extra):
    return client.post("/api/sales/", {"warehouse": warehouse_id, "items": items, **extra}, format="json")


def test_sale_reduces_stock_and_counts_revenue(client, stocked, warehouse_id):
    v = stocked["variants"][0]["id"]
    res = sell(client, warehouse_id, [{"variant": v, "quantity": 2}], payment="card", discount=8000)
    assert res.status_code == 201, res.data
    assert res.data["subtotal"] == 2 * 189000
    assert res.data["total"] == 2 * 189000 - 8000

    product = client.get(f"/api/products/{stocked['id']}/").data
    assert product["variants"][0]["stock_total"] == 3

    today = client.get("/api/dashboard/").data["today"]
    assert today["revenue"] == 370000
    assert today["profit"] == 370000 - 2 * 120000
    assert today["checks"] == 1


def test_sale_more_than_stock_rejected(client, stocked, warehouse_id):
    res = sell(client, warehouse_id, [{"variant": stocked["variants"][0]["id"], "quantity": 6}])
    assert res.status_code == 400
    assert client.get(f"/api/products/{stocked['id']}/").data["total_stock"] == 30


def test_credit_sale_needs_customer(client, stocked, warehouse_id):
    items = [{"variant": stocked["variants"][0]["id"], "quantity": 1}]
    assert sell(client, warehouse_id, items, payment="credit").status_code == 400
    assert sell(client, warehouse_id, items, payment="credit", customer_name="Dilnoza").status_code == 201


def test_product_discount_used_in_sale(client, stocked, warehouse_id):
    client.post("/api/stale/discount/", {"product": stocked["id"], "discount": 20}, format="json")
    res = sell(client, warehouse_id, [{"variant": stocked["variants"][0]["id"], "quantity": 1}])
    assert res.data["total"] == 189000 * 80 // 100


def test_transfer_moves_stock(client, stocked, warehouse_id):
    second = client.post("/api/warehouses/", {"name": "2-do'kon"}, format="json").data["id"]
    v = stocked["variants"][0]["id"]
    res = client.post(
        "/api/transfers/", {"source": warehouse_id, "target": second, "items": [{"variant": v, "quantity": 3}]},
        format="json",
    )
    assert res.status_code == 201, res.data
    assert client.get(f"/api/products/{stocked['id']}/?warehouse={second}").data["total_stock"] == 3
    assert client.get(f"/api/products/{stocked['id']}/?warehouse={warehouse_id}").data["total_stock"] == 27
    same = client.post(
        "/api/transfers/", {"source": second, "target": second, "items": [{"variant": v, "quantity": 1}]},
        format="json",
    )
    assert same.status_code == 400


def _age(product_id, days):
    old = timezone.now() - timedelta(days=days)
    StockMovement.objects.filter(variant__product_id=product_id).update(created_at=old)


def test_stale_levels_follow_days_and_season(client, owner, warehouse_id, monkeypatch):
    import insights.analytics as a

    monkeypatch.setattr(a.timezone, "localdate", lambda: timezone.datetime(2026, 10, 20).date())
    fresh = make_product(client, sku="A1", name="Yangi ko'ylak")
    medium = make_product(client, sku="A2", name="O'rtacha ko'ylak")
    old = make_product(client, sku="A3", name="Eski ko'ylak")
    summer = make_product(client, sku="A4", name="Yozgi futbolka", season="summer")
    winter = make_product(client, sku="A5", name="Qishki kurtka", season="winter")
    for p in (fresh, medium, old, summer, winter):
        receive(client, warehouse_id, [{"variant": p["variants"][0]["id"], "quantity": 4}])
    _age(medium["id"], 40)
    _age(old["id"], 75)
    _age(summer["id"], 10)
    _age(winter["id"], 90)

    data = client.get("/api/stale/").data
    levels = {i["name"]: i["level"] for i in data["items"]}
    assert "Yangi ko'ylak" not in levels
    assert levels["O'rtacha ko'ylak"] == "medium"
    assert levels["Eski ko'ylak"] == "high"
    assert levels["Yozgi futbolka"] == "high"  # mavsumi o'tgan
    assert levels["Qishki kurtka"] == "watch"  # mavsumi kelmoqda
    assert data["summary"]["count"] == 3
    assert client.get("/api/products/?status=stale").data["count"] == 3


def test_recent_sale_clears_stale(client, owner, warehouse_id):
    p = make_product(client, sku="B1")
    receive(client, warehouse_id, [{"variant": p["variants"][0]["id"], "quantity": 4}])
    _age(p["id"], 90)
    assert any(i["product"] == p["id"] for i in client.get("/api/stale/").data["items"])
    sell(client, warehouse_id, [{"variant": p["variants"][0]["id"], "quantity": 1}])
    assert not any(i["product"] == p["id"] for i in client.get("/api/stale/").data["items"])


def test_report_and_low_stock(client, stocked, warehouse_id):
    v = stocked["variants"][0]["id"]
    sell(client, warehouse_id, [{"variant": v, "quantity": 4}])
    report = client.get("/api/reports/").data
    assert report["totals"]["units"] == 4
    assert report["top"][0]["product"] == stocked["id"]
    assert report["categories"][0]["revenue"] == 4 * 189000

    dash = client.get("/api/dashboard/").data
    assert dash["low_stock"]["count"] == 1
    assert dash["low_stock"]["items"][0]["quantity"] == 1
    assert dash["inventory"]["units"] == 26


def test_shop_settings(client, owner):
    res = client.patch("/api/auth/shop/", {"stale_medium_days": 20, "stale_high_days": 45}, format="json")
    assert res.status_code == 200
    bad = client.patch("/api/auth/shop/", {"stale_medium_days": 50, "stale_high_days": 45}, format="json")
    assert bad.status_code == 400
    months = {"winter": [12, 1, 2], "spring": [3, 4, 5], "summer": [6, 7, 8], "autumn": [9, 10, 10]}
    assert client.patch("/api/auth/shop/", {"season_months": months}, format="json").status_code == 400


def test_period_comparison(client, stocked, warehouse_id):
    from datetime import timedelta

    from django.utils import timezone

    from inventory.models import Variant, Warehouse
    from sales.services import create_sale
    from accounts.models import Shop

    shop = Shop.objects.get()
    v = Variant.objects.get(pk=stocked["variants"][0]["id"])
    wh = Warehouse.objects.get(pk=warehouse_id)
    create_sale(shop=shop, warehouse=wh, items=[{"variant": v, "quantity": 1}], created_at=timezone.now() - timedelta(days=20))
    create_sale(shop=shop, warehouse=wh, items=[{"variant": v, "quantity": 2}], created_at=timezone.now() - timedelta(days=2))
    create_sale(shop=shop, warehouse=wh, items=[{"variant": v, "quantity": 1}])  # bugungi savdo solishtirishga kirmaydi

    cmp = client.get("/api/dashboard/").data["series_compare"]
    assert cmp["days"] == 14
    assert cmp["previous"]["revenue"] == 189000
    assert cmp["change"]["revenue"] == 100  # 2 dona vs 1 dona

    today = timezone.localdate()
    rep = client.get(f"/api/reports/?from={today}&to={today}").data
    assert rep["compare"]["previous"]["revenue"] == 0 and rep["compare"]["change"]["revenue"] is None


def test_report_pdf_download(client, stocked, warehouse_id):
    from django.utils import timezone

    client.post("/api/sales/", {"warehouse": warehouse_id, "items": [{"variant": stocked["variants"][0]["id"], "quantity": 1}]},
                format="json")
    today = timezone.localdate()
    res = client.get(f"/api/reports/pdf/?from={today.replace(day=1)}&to={today}")
    assert res.status_code == 200
    assert res["Content-Type"] == "application/pdf"
    assert "maxzan-hisobot-" in res["Content-Disposition"]
    assert res.content[:5] == b"%PDF-" and len(res.content) > 5000
    assert client.get(f"/api/reports/pdf/?from={today}&to={today.replace(day=1).replace(year=today.year - 2)}").status_code == 400


def test_series_trend_and_partial_compare(client, stocked, warehouse_id):
    from insights.analytics import series_trend

    up = [{"revenue": v} for v in (10, 12, 11, 14, 15, 17)]
    down = [{"revenue": v} for v in (17, 15, 16, 12, 11, 10)]
    noisy = [{"revenue": v} for v in (10, 30, 10, 30, 10, 30, 10, 30, 10, 30, 10, 30, 10, 30, 10)]
    assert series_trend(up)["direction"] == "up"
    assert series_trend(down)["direction"] == "down"
    # Oxirgi kunlar past bo'lsa ham umumiy yo'nalish tasodifiy tebranishga aldanmaydi
    assert series_trend(noisy)["direction"] == "flat"

    # Do'konning birinchi savdosi bugun: 30 kunlik oldingi davr to'liq emas
    from django.utils import timezone
    client.post("/api/sales/", {"warehouse": warehouse_id, "items": [{"variant": stocked["variants"][0]["id"], "quantity": 1}]},
                format="json")
    today = timezone.localdate()
    rep = client.get(f"/api/reports/?from={today}&to={today}").data
    assert rep["compare"]["partial"] is True
    assert set(rep["trend"]) == {"direction", "pct"}


def test_report_xlsx_export(client, stocked, warehouse_id):
    """FR-12: hisobot Excel faylida, raqamlar raqam bo'lib saqlanadi."""
    from io import BytesIO

    from openpyxl import load_workbook

    client.post("/api/sales/", {"warehouse": warehouse_id, "items": [{"variant": stocked["variants"][0]["id"], "quantity": 2}]},
                format="json")
    today = timezone.localdate()
    res = client.get(f"/api/reports/xlsx/?from={today.replace(day=1)}&to={today}")
    assert res.status_code == 200
    assert res["Content-Type"].startswith("application/vnd.openxmlformats")
    assert ".xlsx" in res["Content-Disposition"]
    wb = load_workbook(BytesIO(res.content))
    assert wb.sheetnames == ["Umumiy", "Kunlar", "Eng ko'p sotilgan", "Kam sotilgan", "Kategoriyalar", "To'lov turlari"]
    summary = {row[0]: row[1] for row in wb["Umumiy"].iter_rows(min_row=4, values_only=True) if row and row[0]}
    assert summary["Tushum"] == 2 * stocked["sale_price"]
    assert summary["Cheklar soni"] == 1
    top = list(wb["Eng ko'p sotilgan"].iter_rows(min_row=2, values_only=True))
    assert top[0][2] == 2
