"""Mijozlar: savdoda avtomatik bog'lanish, statistika, qidiruv, ruxsatlar."""

import pytest
from rest_framework.test import APIClient

from accounts.models import User
from sales.models import Customer

from .conftest import register
from .test_inventory import make_product, receive

pytestmark = pytest.mark.django_db


@pytest.fixture
def stock(client, owner, warehouse_id):
    product = make_product(client)
    receive(client, warehouse_id, [{"variant": v["id"], "quantity": 10} for v in product["variants"]])
    return product


def sell(client, warehouse_id, stock, qty=1, **extra):
    data = {"warehouse": warehouse_id, "items": [{"variant": stock["variants"][0]["id"], "quantity": qty}], **extra}
    return client.post("/api/sales/", data, format="json")


def test_sale_with_name_and_phone_creates_one_customer(client, warehouse_id, stock):
    r1 = sell(client, warehouse_id, stock, customer_name="Aziz", customer_phone="90 111 00 00")
    r2 = sell(client, warehouse_id, stock, customer_name="Aziz aka", customer_phone="+998901110000")  # boshqa format
    assert r1.status_code == 201 and r2.status_code == 201
    assert Customer.objects.count() == 1
    assert r1.data["customer"] == r2.data["customer"]
    assert r2.data["customer_name"] == "Aziz"  # chekka mijoz kartochkasidagi ism yoziladi


def test_sale_without_customer_stays_anonymous(client, warehouse_id, stock):
    res = sell(client, warehouse_id, stock)
    assert res.status_code == 201
    assert res.data["customer"] is None
    assert Customer.objects.count() == 0


def test_sale_with_existing_customer_id(client, warehouse_id, stock):
    cid = client.post("/api/customers/", {"name": "Malika", "phone": "977003344"}, format="json").data["id"]
    res = sell(client, warehouse_id, stock, customer=cid, payment="credit")
    assert res.status_code == 201
    assert res.data["customer_name"] == "Malika"
    assert res.data["customer_phone"] == "+998977003344"


def test_invalid_phone_rejected(client, warehouse_id, stock):
    assert sell(client, warehouse_id, stock, customer_name="X", customer_phone="123").status_code == 400
    assert client.post("/api/customers/", {"name": "X", "phone": "123"}, format="json").status_code == 400


def test_customer_stats(client, warehouse_id, stock):
    sell(client, warehouse_id, stock, qty=2, customer_name="Aziz", customer_phone="901110000", discount=9000)
    credit = sell(client, warehouse_id, stock, customer_name="Aziz", customer_phone="901110000", payment="credit").data
    client.post(f"/api/debts/{credit['id']}/pay/", {"amount": 89000}, format="json")
    c = client.get("/api/customers/").data[0]
    assert c["name"] == "Aziz"
    assert c["purchases"] == 2
    assert c["spent"] == 2 * 189000 - 9000 + 189000
    assert c["debt"] == 100000
    assert c["last_purchase"] is not None
    history = client.get(f"/api/customers/{c['id']}/sales/").data
    assert [h["payment"] for h in history] == ["credit", "cash"]  # yangisi birinchi
    assert history[0]["remaining"] == 100000
    assert history[1]["items"] == [{"label": "Klassik ko'ylak · Oq · S", "quantity": 2}]


def test_search_by_name_and_phone(client, owner):
    client.post("/api/customers/", {"name": "Dilnoza Karimova", "phone": "901234567"}, format="json")
    client.post("/api/customers/", {"name": "Jasur", "phone": "935551122"}, format="json")
    assert [c["name"] for c in client.get("/api/customers/?search=diln").data] == ["Dilnoza Karimova"]
    assert [c["name"] for c in client.get("/api/customers/?search=555 11").data] == ["Jasur"]


def test_duplicate_phone_rejected(client, owner):
    client.post("/api/customers/", {"name": "A", "phone": "901234567"}, format="json")
    assert client.post("/api/customers/", {"name": "B", "phone": "+998901234567"}, format="json").status_code == 400


def test_shop_isolation(client, owner):
    cid = client.post("/api/customers/", {"name": "A", "phone": "901234567"}, format="json").data["id"]
    other = APIClient()
    data = register(other, phone="+998935554433", shop="Boshqa")
    other.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
    assert other.get("/api/customers/").data == []
    assert other.get(f"/api/customers/{cid}/").status_code == 404
    # boshqa do'kon mijozini savdoga ulab bo'lmaydi
    wh = other.get("/api/warehouses/").data[0]["id"]
    res = other.post("/api/sales/", {"warehouse": wh, "customer": cid, "items": []}, format="json")
    assert res.status_code == 400


def test_seller_can_add_but_not_edit(client, owner):
    shop = User.objects.get(phone=owner["user"]["phone"]).shop
    User.objects.create_user("+998907776655", "sotuvchi2026", shop=shop, role=User.Role.SELLER, full_name="Ali")
    seller = APIClient()
    token = seller.post("/api/auth/login/", {"phone": "+998907776655", "password": "sotuvchi2026"},
                        format="json").data["access"]
    seller.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    res = seller.post("/api/customers/", {"name": "Yangi mijoz"}, format="json")
    assert res.status_code == 201
    assert seller.patch(f"/api/customers/{res.data['id']}/", {"name": "X"}, format="json").status_code == 403
    assert client.patch(f"/api/customers/{res.data['id']}/", {"name": "Tahrir"}, format="json").status_code == 200
