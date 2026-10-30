"""Nasiya (FR-11, US-11): qarz, qisman to'lov, yopilgan qarz."""

import pytest
from rest_framework.test import APIClient

from accounts.models import User

from .conftest import register
from .test_inventory import make_product, receive

pytestmark = pytest.mark.django_db


@pytest.fixture
def stock(client, owner, warehouse_id):
    product = make_product(client)
    receive(client, warehouse_id, [{"variant": v["id"], "quantity": 5} for v in product["variants"]])
    return product


def credit_sale(client, warehouse_id, stock, qty=2, **extra):
    data = {"warehouse": warehouse_id, "payment": "credit", "customer_name": "Aziz aka",
            "customer_phone": "+998901110000", "items": [{"variant": stock["variants"][0]["id"], "quantity": qty}],
            **extra}
    res = client.post("/api/sales/", data, format="json")
    assert res.status_code == 201, res.data
    return res.data


def test_credit_sale_becomes_open_debt(client, warehouse_id, stock):
    sale = credit_sale(client, warehouse_id, stock, discount=8000)  # 2 x 189 000 - 8 000
    client.post("/api/sales/", {"warehouse": warehouse_id, "items": [{"variant": stock["variants"][1]["id"],
                                                                       "quantity": 1}]}, format="json")  # naqd
    debts = client.get("/api/debts/").data
    assert len(debts) == 1  # naqd savdo nasiyaga kirmaydi
    assert debts[0]["id"] == sale["id"]
    assert debts[0]["total"] == 370000
    assert debts[0]["paid"] == 0
    assert debts[0]["remaining"] == 370000
    assert debts[0]["items"] == [{"label": "Klassik ko'ylak · Oq · S", "quantity": 2, "price": 189000}]


def test_partial_then_full_payment_closes_debt(client, warehouse_id, stock):
    sid = credit_sale(client, warehouse_id, stock)["id"]  # 378 000
    res = client.post(f"/api/debts/{sid}/pay/", {"amount": 100000, "note": "naqd"}, format="json")
    assert res.status_code == 201, res.data
    assert res.data["paid"] == 100000
    assert res.data["remaining"] == 278000
    assert len(res.data["payments"]) == 1
    client.post(f"/api/debts/{sid}/pay/", {"amount": 278000}, format="json")
    assert client.get("/api/debts/").data == []
    closed = client.get("/api/debts/?status=closed").data
    assert [d["id"] for d in closed] == [sid]
    assert closed[0]["remaining"] == 0


def test_invalid_payments_rejected(client, warehouse_id, stock):
    sid = credit_sale(client, warehouse_id, stock)["id"]
    assert client.post(f"/api/debts/{sid}/pay/", {"amount": 378001}, format="json").status_code == 400
    assert client.post(f"/api/debts/{sid}/pay/", {"amount": 0}, format="json").status_code == 400
    client.post(f"/api/debts/{sid}/pay/", {"amount": 378000}, format="json")
    res = client.post(f"/api/debts/{sid}/pay/", {"amount": 1}, format="json")
    assert res.status_code == 400  # to'liq to'langan
    cash = client.post("/api/sales/", {"warehouse": warehouse_id, "items": [{"variant": stock["variants"][1]["id"],
                                                                             "quantity": 1}]}, format="json").data
    assert client.post(f"/api/debts/{cash['id']}/pay/", {"amount": 1}, format="json").status_code == 404


def test_other_shop_cannot_see_or_pay(client, warehouse_id, stock):
    sid = credit_sale(client, warehouse_id, stock)["id"]
    other = APIClient()
    data = register(other, phone="+998935554433", shop="Boshqa")
    other.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
    assert other.get("/api/debts/").data == []
    assert other.post(f"/api/debts/{sid}/pay/", {"amount": 1000}, format="json").status_code == 404


def test_seller_sees_debts_and_accepts_payment(client, owner, warehouse_id, stock):
    sid = credit_sale(client, warehouse_id, stock)["id"]
    shop = User.objects.get(phone=owner["user"]["phone"]).shop
    User.objects.create_user("+998907776655", "sotuvchi2026", shop=shop, role=User.Role.SELLER, full_name="Ali")
    seller = APIClient()
    token = seller.post("/api/auth/login/", {"phone": "+998907776655", "password": "sotuvchi2026"},
                        format="json").data["access"]
    seller.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    assert len(seller.get("/api/debts/").data) == 1
    res = seller.post(f"/api/debts/{sid}/pay/", {"amount": 50000}, format="json")
    assert res.status_code == 201
    assert res.data["payments"][0]["created_by_name"] == "Ali"


def test_dashboard_shows_open_debt(client, warehouse_id, stock):
    sid = credit_sale(client, warehouse_id, stock)["id"]
    client.post(f"/api/debts/{sid}/pay/", {"amount": 78000}, format="json")
    data = client.get("/api/dashboard/").data
    assert data["credit"] == {"customers": 1, "total": 300000}
    credit = next(a for a in data["attention"] if a["kind"] == "credit")
    assert credit["link"] == "/nasiya"
    assert "300 000" in credit["text"]
