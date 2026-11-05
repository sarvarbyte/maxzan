"""seed_demo_users: demo do'konga har rolda hisob qo'shadi, takroriy ishga tushirish xavfsiz."""

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from rest_framework.test import APIClient

from accounts.management.commands.seed_demo_users import DEMO_USERS
from accounts.models import Shop, User
from inventory.management.commands.seed_demo import DEMO_PASSWORD, DEMO_PHONE

pytestmark = pytest.mark.django_db


@pytest.fixture
def demo_shop():
    shop = Shop.objects.create(name="Moda Butik (demo)")
    User.objects.create_user(DEMO_PHONE, DEMO_PASSWORD, full_name="Sarvar", shop=shop)
    return shop


def login(phone):
    return APIClient().post("/api/auth/login/", {"phone": phone, "password": DEMO_PASSWORD}, format="json")


def test_creates_one_user_per_role_who_can_log_in(demo_shop):
    call_command("seed_demo_users")
    roles = set(User.objects.filter(shop=demo_shop).values_list("role", flat=True))
    assert roles == set(User.Role.values)
    for spec in DEMO_USERS:
        res = login(spec["phone"])
        assert res.status_code == 200, res.data
        assert res.data["user"]["role"] == spec["role"]
        assert res.data["user"]["shop"]["id"] == demo_shop.id
    assert login(DEMO_PHONE).data["user"]["role"] == "owner"


def test_is_idempotent_and_restores_changed_account(demo_shop):
    call_command("seed_demo_users")
    seller = User.objects.get(phone=DEMO_USERS[0]["phone"])
    seller.is_active = False
    seller.set_password("boshqa-parol")
    seller.save()
    call_command("seed_demo_users")
    assert User.objects.filter(shop=demo_shop).count() == 1 + len(DEMO_USERS)
    assert login(seller.phone).status_code == 200


def test_does_not_touch_other_shops(demo_shop):
    other = Shop.objects.create(name="Boshqa")
    User.objects.create_user(DEMO_USERS[0]["phone"], "begona-parol", shop=other)
    with pytest.raises(CommandError):
        call_command("seed_demo_users")
    assert User.objects.get(phone=DEMO_USERS[0]["phone"]).shop == other


def test_requires_demo_shop():
    with pytest.raises(CommandError):
        call_command("seed_demo_users")
