"""Login blokirovkasi (FR-10): 5 marta noto'g'ri parol -> 15 daqiqa blok."""

import time

import pytest

from .conftest import register

pytestmark = pytest.mark.django_db

PHONE = "+998901234567"


def try_login(client, password, phone=PHONE):
    return client.post("/api/auth/login/", {"phone": phone, "password": password}, format="json")


def test_five_wrong_passwords_lock_the_account(client):
    register(client)
    for _ in range(5):
        assert try_login(client, "xato-parol").status_code == 400
    res = try_login(client, "maxzan2026")  # to'g'ri parol ham kirmaydi
    assert res.status_code == 429
    assert "15 daqiqadan keyin" in res.data["detail"]


def test_success_resets_counter(client):
    register(client)
    for _ in range(4):
        try_login(client, "xato-parol")
    assert try_login(client, "maxzan2026").status_code == 200
    for _ in range(4):
        assert try_login(client, "xato-parol").status_code == 400  # hisob yangidan boshlandi


def test_lock_expires_after_15_minutes(client, monkeypatch):
    register(client)
    for _ in range(5):
        try_login(client, "xato-parol")
    assert try_login(client, "maxzan2026").status_code == 429
    now = time.time()
    monkeypatch.setattr("accounts.serializers.time.time", lambda: now + 15 * 60 + 1)
    assert try_login(client, "maxzan2026").status_code == 200


def test_lock_is_per_phone_and_any_format(client):
    register(client)
    register(client, phone="+998935554433", shop="Boshqa")
    for _ in range(5):
        try_login(client, "xato", phone="90 123 45 67")  # boshqa formatda yozilsa ham bir raqam
    assert try_login(client, "maxzan2026").status_code == 429
    assert try_login(client, "maxzan2026", phone="+998935554433").status_code == 200
