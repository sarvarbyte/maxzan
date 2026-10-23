from django.db import models

from accounts.models import Shop
from inventory.models import Product


class Advice(models.Model):
    """Fonda tayyorlangan tavsiya. Sahifa uni bazadan darhol o'qiydi (AI'ni kutmaydi)."""

    class Kind(models.TextChoices):
        STALE = "stale", "Astatka"

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="advice")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, null=True, blank=True, related_name="advice")
    action = models.CharField(max_length=20, blank=True)
    discount = models.PositiveSmallIntegerField(default=0)
    target = models.CharField("qaysi omborga", max_length=120, blank=True)
    text = models.TextField()
    provider = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["shop", "kind", "product"], name="uniq_advice")]


class AdviceRun(models.Model):
    """Har bir tavsiya turini oxirgi marta qachon va qaysi provayder tayyorlagani."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="advice_runs")
    kind = models.CharField(max_length=20)
    finished_at = models.DateTimeField(auto_now=True)
    ok = models.BooleanField(default=False)
    provider = models.CharField(max_length=40, blank=True)
    error = models.CharField(max_length=500, blank=True)
    summary = models.TextField(blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["shop", "kind"], name="uniq_advice_run")]
