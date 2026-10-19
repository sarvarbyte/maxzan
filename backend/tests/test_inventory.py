import pytest

from .conftest import register

pytestmark = pytest.mark.django_db


def make_product(client, **extra):
    payload = {
        "name": "Klassik ko'ylak",
        "sku": "ART-010",
        "cost_price": 120000,
        "sale_price": 189000,
        "season": "all",
        "variants": [
            {"color": c, "size": s} for c in ("Oq", "Ko'k") for s in ("S", "M", "L")
        ],
        **extra,
    }
    res = client.post("/api/products/", payload, format="json")
    assert res.status_code == 201, res.data
    return res.data


def receive(client, warehouse_id, items):
    res = client.post(
        "/api/receipts/",
        {"warehouse": warehouse_id, "supplier": "Ali Tekstil", "items": items},
        format="json",
    )
    assert res.status_code == 201, res.data
    return res.data


def test_create_product_with_variant_matrix(client, owner):
    product = make_product(client)
    assert product["variant_count"] == 6
    assert product["total_stock"] == 0
    assert product["status"] == "out"


def test_product_without_variants_gets_single_default(client, owner):
    product = make_product(client, sku="ART-011", variants=[])
    assert product["variant_count"] == 1


def test_duplicate_variant_rejected(client, owner):
    res = client.post(
        "/api/products/",
        {"name": "X", "variants": [{"color": "Oq", "size": "M"}, {"color": "oq ", "size": "m"}]},
        format="json",
    )
    assert res.status_code == 400


def test_duplicate_sku_rejected(client, owner):
    make_product(client)
    res = client.post("/api/products/", {"name": "Boshqa", "sku": "art-010"}, format="json")
    assert res.status_code == 400


def test_receipt_increases_stock_and_status(client, owner, warehouse_id):
    product = make_product(client)
    variants = product["variants"]
    receive(client, warehouse_id, [{"variant": v["id"], "quantity": 5, "unit_cost": 120000} for v in variants])

    detail = client.get(f"/api/products/{product['id']}/").data
    assert detail["total_stock"] == 30
    assert detail["status"] == "ok"
    assert detail["variants"][0]["stocks"] == [{"warehouse": warehouse_id, "quantity": 5}]

    # Bitta variantni 1 taga tushirsak "kam qolgan" bo'ladi.
    client.post(
        "/api/stock/adjust/", {"variant": variants[0]["id"], "warehouse": warehouse_id, "quantity": 1}, format="json"
    )
    assert client.get(f"/api/products/{product['id']}/").data["status"] == "low"
    assert client.get("/api/products/?status=low").data["count"] == 1
    assert client.get("/api/products/?status=ok").data["count"] == 0

    history = client.get(f"/api/movements/?product={product['id']}").data["results"]
    assert history[0]["kind"] == "adjust" and history[0]["quantity"] == -4


def test_stock_cannot_go_negative(client, owner, warehouse_id):
    from inventory.models import Variant, Warehouse
    from inventory.services import move_stock
    from rest_framework.exceptions import ValidationError

    product = make_product(client)
    variant = Variant.objects.get(pk=product["variants"][0]["id"])
    with pytest.raises(ValidationError):
        move_stock(variant=variant, warehouse=Warehouse.objects.get(pk=warehouse_id), delta=-1, kind="sale")


def test_update_variants_sync(client, owner, warehouse_id):
    product = make_product(client)
    variants = product["variants"]
    receive(client, warehouse_id, [{"variant": variants[0]["id"], "quantity": 3}])

    keep = [{"id": variants[0]["id"], "color": "Oq", "size": "S"}, {"color": "Qora", "size": "XL"}]
    res = client.patch(f"/api/products/{product['id']}/", {"variants": keep}, format="json")
    assert res.status_code == 200, res.data
    assert res.data["variant_count"] == 2

    # Harakati bor variantni o'chirib bo'lmaydi.
    res = client.patch(
        f"/api/products/{product['id']}/", {"variants": [{"color": "Qora", "size": "XL"}]}, format="json"
    )
    assert res.status_code == 400


def test_delete_with_history_archives(client, owner, warehouse_id):
    product = make_product(client)
    receive(client, warehouse_id, [{"variant": product["variants"][0]["id"], "quantity": 1}])
    assert client.delete(f"/api/products/{product['id']}/").status_code == 204
    assert client.get("/api/products/").data["count"] == 0
    assert client.get("/api/products/?archived=1").data["count"] == 1


def test_search_by_name_and_sku(client, owner):
    make_product(client)
    make_product(client, name="Krossovka", sku="ART-047", variants=[{"size": "41"}])
    assert client.get("/api/products/?search=kross").data["count"] == 1
    assert client.get("/api/products/?search=ART-0").data["count"] == 2


def test_shops_are_isolated(client, owner, warehouse_id):
    product = make_product(client)

    other = register(client, phone="+998935554433", shop="Boshqa do'kon")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {other['access']}")
    assert client.get("/api/products/").data["count"] == 0
    assert client.get(f"/api/products/{product['id']}/").status_code == 404
    other_wh = client.get("/api/warehouses/").data[0]["id"]
    res = client.post(
        "/api/receipts/",
        {"warehouse": other_wh, "items": [{"variant": product["variants"][0]["id"], "quantity": 1}]},
        format="json",
    )
    assert res.status_code == 400


def test_dashboard(client, owner, warehouse_id):
    product = make_product(client)
    receive(client, warehouse_id, [{"variant": product["variants"][0]["id"], "quantity": 2}])
    data = client.get("/api/dashboard/").data
    assert data["product_count"] == 1
    assert data["total_units"] == 2
    assert data["stock_value_cost"] == 240000
    assert data["low_variants"] == 1
    assert data["out_variants"] == 5
