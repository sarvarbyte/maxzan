import json
import urllib.error
from datetime import timedelta

import pytest
from django.test import override_settings
from django.utils import timezone

from advisor import llm, services
from advisor.models import Advice
from inventory.models import StockMovement

from .test_inventory import make_product, receive

pytestmark = pytest.mark.django_db

PROVIDERS = [
    {"name": "groq", "url": "http://groq", "key": "k1", "models": ["m1"]},
    {"name": "gemini", "url": "http://gemini", "key": "k2", "models": ["m2"]},
    {"name": "openrouter", "url": "http://or", "key": "", "models": ["m3"]},  # kalitsiz: o'tkazib yuboriladi
]


@pytest.fixture(autouse=True)
def ai_settings(settings):
    settings.AI_PROVIDERS = PROVIDERS
    settings.AI_BACKGROUND = False
    settings.AI_COOLDOWN_SECONDS = 60
    llm.reset_state()
    yield
    llm.reset_state()


def busy(code=429):
    return urllib.error.HTTPError("u", code, "busy", {}, None)


def fake_post(script):
    """script: provayder nomi -> javob matni yoki Exception."""
    calls = []

    def _post(provider, model, messages, max_tokens, json_mode):
        calls.append(provider["name"])
        value = script[provider["name"]]
        if isinstance(value, Exception):
            raise value
        return value

    return _post, calls


def test_falls_back_to_next_provider_and_cools_down(monkeypatch):
    post, calls = fake_post({"groq": busy(), "gemini": "salom"})
    monkeypatch.setattr(llm, "_post", post)
    result = llm.complete([{"role": "user", "content": "x"}])
    assert result.provider == "gemini" and result.text == "salom"
    assert calls == ["groq", "gemini"]

    # Groq "band" bo'lgani uchun keyingi so'rovda umuman chaqirilmaydi.
    llm.complete([{"role": "user", "content": "y"}])
    assert calls == ["groq", "gemini", "gemini"]
    status = {s["name"]: s for s in llm.provider_status()}
    assert status["groq"]["cooling_down"] and status["groq"]["last_error"] == "HTTP 429"
    assert not status["openrouter"]["configured"]


def test_all_providers_fail(monkeypatch):
    post, _ = fake_post({"groq": busy(503), "gemini": TimeoutError()})
    monkeypatch.setattr(llm, "_post", post)
    with pytest.raises(llm.AIUnavailable):
        llm.complete([{"role": "user", "content": "x"}])


def test_no_keys_means_rule_fallback(settings, client, owner):
    settings.AI_PROVIDERS = [{**p, "key": ""} for p in PROVIDERS]
    assert services.refresh_in_background(1) is False
    data = client.post("/api/advice/ask/", {"question": "Bugun qancha sotdik?"}, format="json").data
    assert data["ok"] is False and "javob bera olmadi" in data["answer"]
    assert client.get("/api/advice/").data["ai_enabled"] is False


def test_json_wrapped_in_code_fence(monkeypatch):
    post, _ = fake_post({"groq": '```json\n{"a": 1}\n```', "gemini": "-"})
    monkeypatch.setattr(llm, "_post", post)
    data, result = llm.complete_json([{"role": "user", "content": "x"}])
    assert data == {"a": 1} and result.provider == "groq"


def _stale_product(client, warehouse_id, sku):
    p = make_product(client, sku=sku, name=f"Tovar {sku}")
    receive(client, warehouse_id, [{"variant": p["variants"][0]["id"], "quantity": 6, "unit_cost": 100000}])
    StockMovement.objects.filter(variant__product_id=p["id"]).update(created_at=timezone.now() - timedelta(days=80))
    return p


def test_stale_advice_is_validated_and_stored(monkeypatch, client, owner, warehouse_id):
    a = _stale_product(client, warehouse_id, "S1")
    b = _stale_product(client, warehouse_id, "S2")
    answer = {"items": [
        {"id": a["id"], "action": "discount", "discount": 90, "text": "80 kun sotilmadi, 6 dona. 25% chegirma qiling."},
        {"id": b["id"], "action": "teleport", "text": "noto'g'ri amal"},
        {"id": 999999, "action": "hold", "text": "begona tovar"},
    ]}
    post, _ = fake_post({"groq": json.dumps(answer), "gemini": "-"})
    monkeypatch.setattr(llm, "_post", post)

    run = services.refresh_stale_advice(owner_shop(owner))
    assert run.ok and run.provider == "groq"
    saved = list(Advice.objects.all())
    assert [x.product_id for x in saved] == [a["id"]]
    assert saved[0].discount == 50  # 50% dan oshmaydi

    data = client.get("/api/advice/").data
    assert data["stale"][a["id"]]["action"] == "discount"


def owner_shop(owner):
    from accounts.models import User

    return User.objects.get(pk=owner["user"]["id"]).shop


def test_reorder_plan_math(client, owner, warehouse_id):
    from inventory.models import Variant, Warehouse
    from sales.services import create_sale

    p = make_product(client, sku="R1", variants=[{"color": "Oq", "size": "M"}])
    receive(client, warehouse_id, [{"variant": p["variants"][0]["id"], "quantity": 20}])
    shop = owner_shop(owner)
    v = Variant.objects.get(pk=p["variants"][0]["id"])
    wh = Warehouse.objects.get(pk=warehouse_id)
    for d in range(14):  # 28 kunda 14 dona sotilgan: kuniga 0,5
        create_sale(shop=shop, warehouse=wh, items=[{"variant": v, "quantity": 1}],
                    created_at=timezone.now() - timedelta(days=d * 2))
    plan = services.reorder_plan(shop)
    row = plan[0]
    assert row["quantity"] == 6 and row["sold_28"] == 14
    assert row["days_left"] == 12.0 and row["urgent"]
    assert row["order_qty"] == 16  # 0,5 * (14 + 30) - 6

    data = client.get("/api/advice/reorder/").data
    assert data["items"][0]["variant"] == v.id
    assert "buyurtma kerak, shundan" in data["summary"]  # AI yo'q: qoidaga asoslangan xulosa


def test_product_suggest_rule_and_ai(monkeypatch, client, owner):
    client.post("/api/categories/", {"name": "Kiyim-kechak"}, format="json")
    client.post("/api/categories/", {"name": "Oyoq kiyim"}, format="json")

    post, _ = fake_post({"groq": busy(), "gemini": busy(500)})
    monkeypatch.setattr(llm, "_post", post)
    rule = client.post("/api/advice/product-suggest/", {"name": "Qishki kurtka qora"}, format="json").data
    assert rule["source"] == "rule" and rule["season"] == "winter"
    assert rule["category"] == "Kiyim-kechak" and "Qora" in rule["colors"]

    llm.reset_state()
    ai = {"category": "Oyoq kiyim", "season": "all", "sizes": "shoes", "colors": ["Oq", "Qora"], "note": "ok"}
    post, _ = fake_post({"groq": json.dumps(ai), "gemini": "-"})
    monkeypatch.setattr(llm, "_post", post)
    res = client.post("/api/advice/product-suggest/", {"name": "Krossovka"}, format="json").data
    assert res["source"] == "groq" and res["sizes"] == "shoes" and res["category"] == "Oyoq kiyim"


def test_ask_uses_shop_context(monkeypatch, client, owner):
    seen = {}

    def post(provider, model, messages, max_tokens, json_mode):
        seen["messages"] = messages
        return "Bugun tushum 0 so'm."

    monkeypatch.setattr(llm, "_post", post)
    data = client.post("/api/advice/ask/", {"question": "Bugun qancha sotdik?"}, format="json").data
    assert data["ok"] and data["source"] == "groq"
    assert "bugun" in seen["messages"][1]["content"]  # holat AI'ga berildi
    assert seen["messages"][-1] == {"role": "user", "content": "Bugun qancha sotdik?"}


def test_real_http_roundtrip_and_429(settings):
    """Haqiqiy HTTP so'rov: lokal soxta server birinchi provayderda 429, ikkinchisida javob qaytaradi."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    seen = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            seen.append((self.path, self.headers["Authorization"], body["model"]))
            if self.path == "/busy":
                self.send_response(429)
                self.end_headers()
                return
            payload = json.dumps({"choices": [{"message": {"content": "Javob tayyor"}}]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(payload)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}"
    settings.AI_PROVIDERS = [
        {"name": "groq", "url": f"{base}/busy", "key": "a", "models": ["m1"]},
        {"name": "gemini", "url": f"{base}/ok", "key": "b", "models": ["m2"]},
    ]
    try:
        result = llm.complete([{"role": "user", "content": "salom"}])
    finally:
        server.shutdown()
    assert result.text == "Javob tayyor" and result.provider == "gemini"
    assert seen == [("/busy", "Bearer a", "m1"), ("/ok", "Bearer b", "m2")]


def test_missing_model_falls_through_to_next_and_discovery(settings):
    """404 (model yo'qolgan) bo'lsa keyingi model, ro'yxat tugasa /models'dan topilgan model sinaladi."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    tried = []

    class Handler(BaseHTTPRequestHandler):
        def _send(self, code, payload=None):
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            if payload is not None:
                self.wfile.write(json.dumps(payload).encode())

        def do_GET(self):  # /v1/models
            assert self.headers["User-Agent"].startswith("Maxzan")
            self._send(200, {"data": [{"id": "models/x-tts"}, {"id": "models/new-flash-latest"}]})

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            tried.append(body["model"])
            if body["model"] != "new-flash-latest":
                return self._send(404, {"error": "gone"})
            self._send(200, {"choices": [{"message": {"content": "ok"}}]})

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    settings.AI_PROVIDERS = [{"name": "gemini", "url": f"http://127.0.0.1:{server.server_port}/v1/chat/completions",
                              "key": "k", "models": ["old-1", "old-2"]}]
    try:
        first = llm.complete([{"role": "user", "content": "x"}])
        second = llm.complete([{"role": "user", "content": "y"}])
    finally:
        server.shutdown()
    assert first.model == "new-flash-latest" and second.model == "new-flash-latest"
    # Ikkinchi so'rovda eski modellar qayta sinalmaydi.
    assert tried == ["old-1", "old-2", "new-flash-latest", "new-flash-latest"]
