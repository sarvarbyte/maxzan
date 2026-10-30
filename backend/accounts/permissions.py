"""Rolga asoslangan ruxsatlar (FR-09, NFR-03).

Egasi (owner) hamma narsani ko'radi. Sotuvchi (seller) faqat savdo qiladi, qoldiqni va o'z sotuvlarini
ko'radi: tannarx, foyda, kirim, hisobotlar va sozlamalar unga yopiq.
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import User

OWNER_ONLY_MESSAGE = "Bu bo'lim faqat do'kon egasi uchun."

# Sotuvchiga ko'rsatilmaydigan maydonlar: tannarx va undan hisoblanadigan har qanday summa.
COST_KEYS = {
    "cost", "cost_price", "unit_cost", "total_cost", "profit", "value", "past_value",
    "missing_cost", "missing_cost_products", "expected_return",
}


def is_owner(user) -> bool:
    return getattr(user, "role", None) == User.Role.OWNER


class IsOwner(BasePermission):
    """Faqat do'kon egasi."""

    message = OWNER_ONLY_MESSAGE

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and is_owner(request.user))


class IsOwnerOrReadOnly(BasePermission):
    """Ko'rish hamma uchun, o'zgartirish faqat egasi uchun."""

    message = OWNER_ONLY_MESSAGE

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return request.method in SAFE_METHODS or is_owner(request.user)


def hide_costs(data):
    """Javobdagi tannarx va foyda qiymatlarini None qiladi (kalitlar qoladi, frontend sinmaydi)."""
    if isinstance(data, dict):
        return {k: (None if k in COST_KEYS else hide_costs(v)) for k, v in data.items()}
    if isinstance(data, list):
        return [hide_costs(v) for v in data]
    return data
