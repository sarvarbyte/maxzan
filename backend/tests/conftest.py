import pytest
from django.core.cache import cache
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def clear_cache():
    """Login blok hisoblagichlari testlar orasida aralashmasin."""
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def client():
    return APIClient()


def register(client, phone="+998901234567", shop="Moda Butik"):
    res = client.post(
        "/api/auth/register/",
        {"shop_name": shop, "full_name": "Sarvar", "phone": phone, "password": "maxzan2026"},
        format="json",
    )
    assert res.status_code == 201, res.data
    return res.data


@pytest.fixture
def owner(client):
    data = register(client)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
    return data


@pytest.fixture
def warehouse_id(client, owner):
    return client.get("/api/warehouses/").data[0]["id"]
