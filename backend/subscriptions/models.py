from datetime import timedelta

from django.db import models
from django.utils import timezone

from accounts.models import Shop

from . import plans


class Subscription(models.Model):
    """Biznes (do'kon egasi) obunasi. To'lov hozircha yo'q: tarif demo tarzda almashtiriladi."""

    class Plan(models.TextChoices):
        START = "start", "Start"
        BUSINESS = "business", "Biznes"
        PRO = "pro", "Pro"

    class Status(models.TextChoices):
        TRIAL = "trial", "Sinov"
        ACTIVE = "active", "Faol"

    shop = models.OneToOneField(Shop, on_delete=models.CASCADE, related_name="subscription")
    plan = models.CharField("tarif", max_length=10, choices=Plan.choices, default=plans.TRIAL_PLAN)
    status = models.CharField("holat", max_length=10, choices=Status.choices, default=Status.TRIAL)
    trial_ends_at = models.DateTimeField("sinov tugashi", null=True, blank=True)
    started_at = models.DateTimeField("boshlangan", default=timezone.now)

    class Meta:
        verbose_name = "obuna"
        verbose_name_plural = "obunalar"

    def __str__(self):
        return f"{self.shop} · {self.get_plan_display()} ({self.get_status_display()})"

    @classmethod
    def for_shop(cls, shop) -> "Subscription":
        """Obunasi yo'q eski bizneslarga birinchi murojaatda sinov ochiladi."""
        sub = getattr(shop, "_subscription_cache", None)
        if sub is None:
            sub, _ = cls.objects.get_or_create(shop=shop, defaults=cls.trial_defaults())
            shop._subscription_cache = sub
        return sub

    @staticmethod
    def trial_defaults() -> dict:
        now = timezone.now()
        return {"plan": plans.TRIAL_PLAN, "status": Subscription.Status.TRIAL, "started_at": now,
                "trial_ends_at": now + timedelta(days=plans.TRIAL_DAYS)}

    @property
    def trial_active(self) -> bool:
        return self.status == self.Status.TRIAL and bool(self.trial_ends_at) and self.trial_ends_at > timezone.now()

    @property
    def effective_plan(self) -> str:
        """Amaldagi tarif: sinov tugagan bo'lsa Start."""
        if self.status == self.Status.TRIAL and not self.trial_active:
            return plans.AFTER_TRIAL_PLAN
        return self.plan

    @property
    def trial_days_left(self) -> int | None:
        if self.status != self.Status.TRIAL or not self.trial_ends_at:
            return None
        seconds = (self.trial_ends_at - timezone.now()).total_seconds()
        return max(0, -int(-seconds // 86400))  # yuqoriga yaxlitlash

    def has(self, feature: str) -> bool:
        return feature in plans.plan_features(self.effective_plan)

    def limit(self, key: str):
        return plans.plan_limit(self.effective_plan, key)
