import pytest

from .conftest import register

pytestmark = pytest.mark.django_db


def test_register_creates_shop_and_default_warehouse(client):
    data = register(client, phone="90 123 45 67")
    assert data["user"]["phone"] == "+998901234567"
    assert data["user"]["shop"]["name"] == "Moda Butik"
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
    warehouses = client.get("/api/warehouses/").data
    assert [w["name"] for w in warehouses] == ["Asosiy ombor"]


def test_login_accepts_any_phone_format(client):
    register(client)
    res = client.post("/api/auth/login/", {"phone": "998 90 123-45-67", "password": "maxzan2026"}, format="json")
    assert res.status_code == 200
    assert "access" in res.data


def test_login_wrong_password(client):
    register(client)
    res = client.post("/api/auth/login/", {"phone": "+998901234567", "password": "xato-parol"}, format="json")
    assert res.status_code == 400


def test_duplicate_phone_rejected(client):
    register(client)
    res = client.post(
        "/api/auth/register/",
        {"shop_name": "B", "full_name": "B", "phone": "901234567", "password": "maxzan2026"},
        format="json",
    )
    assert res.status_code == 400
    assert "phone" in res.data


def test_invalid_phone_rejected(client):
    res = client.post(
        "/api/auth/register/",
        {"shop_name": "B", "full_name": "B", "phone": "12345", "password": "maxzan2026"},
        format="json",
    )
    assert res.status_code == 400


def test_api_requires_auth(client):
    assert client.get("/api/products/").status_code == 401


def test_access_token_lives_15_minutes(client):
    """NFR-03: kirish tokeni 15 daqiqa, keyin refresh orqali yangilanadi."""
    from rest_framework_simplejwt.tokens import AccessToken

    data = register(client)
    token = AccessToken(data["access"])
    assert token["exp"] - token["iat"] == 15 * 60
    res = client.post("/api/auth/refresh/", {"refresh": data["refresh"]}, format="json")
    assert res.status_code == 200
    assert "access" in res.data
