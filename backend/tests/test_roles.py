"""Rollar va ruxsatlar (FR-09, NFR-03): sotuvchi tannarx va foydani ko'rmaydi."""

import pytest
from rest_framework.test import APIClient

from accounts.models import User

from .test_inventory import make_product, receive

pytestmark = pytest.mark.django_db

SELLER_PHONE = "+998907776655"


@pytest.fixture
def shop_data(client, owner, warehouse_id):
    """Ega tovar qo'shadi, kirim qiladi va do'koniga sotuvchi yaratadi."""
    product = make_product(client)
    receive(client, warehouse_id, [{"variant": v["id"], "quantity": 5, "unit_cost": 120000}
                                   for v in product["variants"]])
    shop = User.objects.get(phone=owner["user"]["phone"]).shop
    User.objects.create_user(SELLER_PHONE, "sotuvchi2026", shop=shop, role=User.Role.SELLER, full_name="Ali")
    return {"product": product, "warehouse": warehouse_id}


@pytest.fixture
def seller(shop_data):
    c = APIClient()
    res = c.post("/api/auth/login/", {"phone": SELLER_PHONE, "password": "sotuvchi2026"}, format="json")
    assert res.status_code == 200, res.data
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
    return c


def test_owner_sees_cost_price(client, shop_data):
    res = client.get(f"/api/products/{shop_data['product']['id']}/")
    assert res.data["cost_price"] == 120000


def test_seller_sees_products_without_cost(seller, shop_data):
    res = seller.get("/api/products/")
    assert res.status_code == 200
    item = res.data["results"][0]
    assert "cost_price" not in item
    assert item["total_stock"] == 30  # qoldiq ko'rinadi


@pytest.mark.parametrize("url", ["/api/receipts/", "/api/reports/", "/api/reports/pdf/", "/api/reports/xlsx/", "/api/stale/",
                                 "/api/transfers/", "/api/advice/", "/api/advice/reorder/"])
def test_seller_blocked_from_owner_pages(seller, url):
    assert seller.get(url).status_code == 403


def test_seller_cannot_change_products_or_settings(seller, shop_data):
    assert seller.post("/api/products/", {"name": "Yangi"}, format="json").status_code == 403
    pid = shop_data["product"]["id"]
    assert seller.patch(f"/api/products/{pid}/", {"sale_price": 1}, format="json").status_code == 403
    assert seller.post("/api/stale/discount/", {"product": pid, "discount": 50}, format="json").status_code == 403
    assert seller.patch("/api/auth/shop/", {"name": "X"}, format="json").status_code == 403


def test_seller_dashboard_hides_profit(seller, shop_data):
    v = shop_data["product"]["variants"][0]["id"]
    seller.post("/api/sales/", {"warehouse": shop_data["warehouse"], "items": [{"variant": v, "quantity": 1}]},
                format="json")
    data = seller.get("/api/dashboard/").data
    assert data["today"]["revenue"] == 189000  # tushum ko'rinadi
    assert data["today"]["profit"] is None
    assert data["inventory"]["value"] is None
    assert all(day["profit"] is None for day in data["series"])
    assert data["stale"]["top"] == []


def test_seller_can_sell_and_sees_only_own_sales(client, seller, shop_data):
    v = shop_data["product"]["variants"][0]["id"]
    sale = {"warehouse": shop_data["warehouse"], "items": [{"variant": v, "quantity": 1}]}
    assert client.post("/api/sales/", sale, format="json").status_code == 201  # ega sotdi
    assert seller.post("/api/sales/", sale, format="json").status_code == 201  # sotuvchi sotdi
    assert len(client.get("/api/sales/").data["results"]) == 2
    assert len(seller.get("/api/sales/").data["results"]) == 1
