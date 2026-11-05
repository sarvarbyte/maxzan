from rest_framework.permissions import BasePermission

from . import plans, services


def requires_feature(feature: str, methods: tuple[str, ...] | None = None):
    """Permission class: tarifda imkoniyat bo'lmasa 403 va o'zbekcha xabar.

    methods berilsa, faqat shu so'rov turlarida tekshiriladi (masalan, faqat POST).
    """

    class PlanFeature(BasePermission):
        message = plans.feature_denied_message(feature)

        def has_permission(self, request, view):
            if methods and request.method not in methods:
                return True
            if not getattr(request.user, "shop", None):
                return True
            services.require_feature(request.user.shop, feature)
            return True

    PlanFeature.__name__ = f"Requires_{feature}"
    return PlanFeature
