from rest_framework.exceptions import PermissionDenied

from . import plans
from .models import Subscription


def subscription(shop) -> Subscription:
    return Subscription.for_shop(shop)


def has_feature(shop, feature: str) -> bool:
    return subscription(shop).has(feature)


def usage(shop) -> dict:
    from inventory.models import Product, Warehouse

    return {
        "stores": Warehouse.objects.filter(shop=shop).count(),
        "users": shop.users.filter(is_active=True).count(),
        "products": Product.objects.filter(shop=shop, is_active=True).count(),
    }


class PlanDenied(PermissionDenied):
    """403: javobda tushunarli xabar va qaysi tarif kerakligi bo'ladi (frontend tarif oynasini ochadi)."""

    def __init__(self, detail: str, code: str, **extra):
        super().__init__({"detail": detail, "code": code, **extra})


def require_feature(shop, feature: str):
    if not has_feature(shop, feature):
        raise PlanDenied(plans.feature_denied_message(feature), "plan_required", feature=feature,
                         required_plan=plans.min_plan_for(feature))


def check_limit(shop, key: str, adding: int = 1):
    """Yangi yozuv qo'shishdan oldin. Pastroq tarifga o'tilganda eski ma'lumot saqlanadi, faqat qo'shish bloklanadi."""
    sub = subscription(shop)
    limit = sub.limit(key)
    if limit is not None and usage(shop)[key] + adding > limit:
        raise PlanDenied(plans.limit_message(sub.effective_plan, key), "plan_limit", limit=key, max=limit)


def serialize(shop) -> dict:
    sub = subscription(shop)
    plan = sub.effective_plan
    return {
        "plan": plan,
        "plan_name": plans.PLANS[plan]["name"],
        "chosen_plan": sub.plan,
        "status": sub.status if sub.trial_active or sub.status != Subscription.Status.TRIAL else "expired",
        "trial_days": plans.TRIAL_DAYS,
        "trial_days_left": sub.trial_days_left if sub.trial_active else None,
        "trial_ends_at": sub.trial_ends_at,
        "started_at": sub.started_at,
        "features": plans.PLANS[plan]["features"],
        "limits": plans.PLANS[plan]["limits"],
        "usage": usage(shop),
        "plans": plans.catalog(),
        "feature_list": plans.features_catalog(),
    }
