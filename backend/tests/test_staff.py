"""Xodimlar (US-09): egasi sotuvchi qo'shadi, bloklaydi; sotuvchi bunga kira olmaydi."""

import pytest
from rest_framework.test import APIClient

from .conftest import register

pytestmark = pytest.mark.django_db

NEW = {"full_name": "Diyorbek", "phone": "90 777 66 55", "password": "sotuvchi2026"}


def login(phone, password):
    c = APIClient()
    res = c.post("/api/auth/login/", {"phone": phone, "password": password}, format="json")
    if res.status_code == 200:
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
    return c, res


def test_owner_adds_seller_who_can_log_in(client, owner):
    res = client.post("/api/auth/staff/", NEW, format="json")
    assert res.status_code == 201, res.data
    assert res.data["role"] == "seller"
    assert res.data["phone"] == "+998907776655"
    assert "password" not in res.data
    _, login_res = login("+998907776655", "sotuvchi2026")
    assert login_res.status_code == 200
    assert login_res.data["user"]["role"] == "seller"
    assert login_res.data["user"]["shop"]["id"] == owner["user"]["shop"]["id"]


def test_list_shows_only_own_shop_sellers(client, owner):
    client.post("/api/auth/staff/", NEW, format="json")
    other = APIClient()
    data = register(other, phone="+998935554433", shop="Boshqa do'kon")
    other.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
    assert other.get("/api/auth/staff/").data == []
    staff = client.get("/api/auth/staff/").data
    assert [s["full_name"] for s in staff] == ["Diyorbek"]
    # Boshqa do'kon egasi bu sotuvchini o'zgartira olmaydi
    assert other.patch(f"/api/auth/staff/{staff[0]['id']}/", {"is_active": False}, format="json").status_code == 404


def test_seller_cannot_manage_staff(client, owner):
    client.post("/api/auth/staff/", NEW, format="json")
    seller, _ = login("+998907776655", "sotuvchi2026")
    assert seller.get("/api/auth/staff/").status_code == 403
    assert seller.post("/api/auth/staff/", {**NEW, "phone": "901110000"}, format="json").status_code == 403


def test_validation(client, owner):
    assert client.post("/api/auth/staff/", {**NEW, "phone": owner["user"]["phone"]}, format="json").status_code == 400
    assert client.post("/api/auth/staff/", {**NEW, "password": "123"}, format="json").status_code == 400
    assert client.post("/api/auth/staff/", {**NEW, "full_name": " "}, format="json").status_code == 400
    assert client.delete("/api/auth/staff/1/").status_code == 405  # o'chirish yo'q, faqat bloklash


def test_blocked_seller_cannot_log_in_or_use_old_token(client, owner):
    sid = client.post("/api/auth/staff/", NEW, format="json").data["id"]
    seller, _ = login("+998907776655", "sotuvchi2026")
    assert seller.get("/api/products/").status_code == 200
    assert client.patch(f"/api/auth/staff/{sid}/", {"is_active": False}, format="json").status_code == 200
    assert seller.get("/api/products/").status_code == 401  # eski token ham ishlamaydi
    _, res = login("+998907776655", "sotuvchi2026")
    assert res.status_code == 400
    client.patch(f"/api/auth/staff/{sid}/", {"is_active": True}, format="json")
    assert login("+998907776655", "sotuvchi2026")[1].status_code == 200


def test_owner_resets_seller_password(client, owner):
    sid = client.post("/api/auth/staff/", NEW, format="json").data["id"]
    client.patch(f"/api/auth/staff/{sid}/", {"password": "yangiparol2026"}, format="json")
    assert login("+998907776655", "sotuvchi2026")[1].status_code == 400
    assert login("+998907776655", "yangiparol2026")[1].status_code == 200
