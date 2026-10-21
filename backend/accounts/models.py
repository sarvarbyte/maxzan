import re

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models

PHONE_RE = re.compile(r"^\+998\d{9}$")


def normalize_phone(raw: str) -> str:
    """'90 123-45-67', '998901234567', '+998 90 123 45 67' -> '+998901234567'."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 9:
        digits = "998" + digits
    phone = "+" + digits
    if not PHONE_RE.match(phone):
        raise ValidationError("Telefon raqam noto'g'ri. Namuna: +998 90 123 45 67")
    return phone


def default_season_months():
    return {"winter": [12, 1, 2], "spring": [3, 4, 5], "summer": [6, 7, 8], "autumn": [9, 10, 11]}


class Shop(models.Model):
    """Biznes (mijoz kompaniya). Barcha ma'lumotlar shu bo'yicha ajratiladi."""

    name = models.CharField("nomi", max_length=120)
    low_stock_threshold = models.PositiveIntegerField(
        "kam qolgan chegarasi", default=2, help_text="Variant qoldig'i shu sondan kam yoki teng bo'lsa 'kam qolgan'."
    )
    stale_medium_days = models.PositiveIntegerField("o'rtacha xavf (kun)", default=30)
    stale_high_days = models.PositiveIntegerField("yuqori xavf (kun)", default=60)
    # Har mavsumga tegishli oylar (1-12). Astatka va mavsumiy tavsiyalar shunga qarab hisoblanadi.
    season_months = models.JSONField("mavsum oylari", default=default_season_months)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "biznes"
        verbose_name_plural = "bizneslar"

    def __str__(self):
        return self.name


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, phone, password=None, **extra):
        user = self.model(phone=normalize_phone(phone), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, phone, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        return self.create_user(phone, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        OWNER = "owner", "Egasi"
        SELLER = "seller", "Sotuvchi"

    phone = models.CharField("telefon", max_length=13, unique=True)
    full_name = models.CharField("ism", max_length=120, blank=True)
    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="users", null=True, blank=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.OWNER)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(auto_now_add=True)

    objects = UserManager()

    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = []

    class Meta:
        verbose_name = "foydalanuvchi"
        verbose_name_plural = "foydalanuvchilar"

    def __str__(self):
        return self.full_name or self.phone
