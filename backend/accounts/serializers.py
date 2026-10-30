import time

from django.contrib.auth import authenticate, password_validation
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework.exceptions import APIException
from rest_framework_simplejwt.tokens import RefreshToken

from inventory.models import Warehouse

from .models import Shop, User, normalize_phone


def phone_field_value(value: str) -> str:
    try:
        return normalize_phone(value)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(exc.messages[0])


def tokens_for(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class ShopSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shop
        fields = ["id", "name", "low_stock_threshold", "stale_medium_days", "stale_high_days", "season_months"]

    def validate_season_months(self, value):
        seasons = {"winter", "spring", "summer", "autumn"}
        if not isinstance(value, dict) or set(value) != seasons:
            raise serializers.ValidationError("To'rt mavsum ham ko'rsatilishi kerak.")
        seen = []
        for months in value.values():
            if not isinstance(months, list) or not all(isinstance(m, int) and 1 <= m <= 12 for m in months):
                raise serializers.ValidationError("Oylar 1 dan 12 gacha raqam bo'lsin.")
            seen += months
        if len(seen) != len(set(seen)):
            raise serializers.ValidationError("Bir oy ikki mavsumga tegishli bo'lmasin.")
        return value

    def validate(self, attrs):
        medium = attrs.get("stale_medium_days", getattr(self.instance, "stale_medium_days", 30))
        high = attrs.get("stale_high_days", getattr(self.instance, "stale_high_days", 60))
        if medium >= high:
            raise serializers.ValidationError("Yuqori xavf kuni o'rtachadan katta bo'lsin.")
        return attrs


class UserSerializer(serializers.ModelSerializer):
    shop = ShopSerializer(read_only=True)

    class Meta:
        model = User
        fields = ["id", "phone", "full_name", "role", "shop"]


class RegisterSerializer(serializers.Serializer):
    shop_name = serializers.CharField(max_length=120)
    full_name = serializers.CharField(max_length=120)
    phone = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate_phone(self, value):
        phone = phone_field_value(value)
        if User.objects.filter(phone=phone).exists():
            raise serializers.ValidationError("Bu raqam bilan hisob allaqachon bor.")
        return phone

    def validate_password(self, value):
        try:
            password_validation.validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    @transaction.atomic
    def create(self, data):
        shop = Shop.objects.create(name=data["shop_name"])
        Warehouse.objects.create(shop=shop, name="Asosiy ombor", is_default=True)
        return User.objects.create_user(
            phone=data["phone"],
            password=data["password"],
            full_name=data["full_name"],
            shop=shop,
            role=User.Role.OWNER,
        )


# Parolni taxmin qilishdan himoya (FR-10): bitta raqamga 5 marta noto'g'ri parol -> 15 daqiqa blok.
# Hisoblagich Django cache'da. Bitta jarayonda standart xotira yetadi; bir nechta server
# jarayoni bo'lsa (production), umumiy cache (masalan, Redis) ulash kerak.
LOGIN_MAX_ATTEMPTS = 5
LOGIN_LOCK_SECONDS = 15 * 60


class LoginLocked(APIException):
    """429 javob. DRF'ning Throttled'i xabarga inglizcha "Expected available in..." qo'shadi, shuning uchun o'zimizniki."""

    status_code = 429
    default_code = "login_locked"


def _fail_key(phone: str) -> str:
    return f"login-fail:{phone}"


def _lock_key(phone: str) -> str:
    return f"login-lock:{phone}"


def check_login_lock(phone: str) -> None:
    until = cache.get(_lock_key(phone))
    if until and until > time.time():
        wait = int(until - time.time())
        minutes = max(1, -(-wait // 60))
        raise LoginLocked(f"Ko'p noto'g'ri urinish. {minutes} daqiqadan keyin qayta urinib ko'ring.")


def register_login_failure(phone: str) -> None:
    fails = cache.get(_fail_key(phone), 0) + 1
    if fails >= LOGIN_MAX_ATTEMPTS:
        cache.set(_lock_key(phone), time.time() + LOGIN_LOCK_SECONDS, LOGIN_LOCK_SECONDS)
        cache.delete(_fail_key(phone))
    else:
        cache.set(_fail_key(phone), fails, LOGIN_LOCK_SECONDS)


class LoginSerializer(serializers.Serializer):
    phone = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        try:
            phone = normalize_phone(attrs["phone"])
        except DjangoValidationError:
            phone = None
        key = phone or attrs["phone"].strip()
        check_login_lock(key)  # blok vaqtida to'g'ri parol ham qabul qilinmaydi
        user = phone and authenticate(self.context.get("request"), phone=phone, password=attrs["password"])
        if not user:
            register_login_failure(key)
            raise serializers.ValidationError("Telefon raqam yoki parol noto'g'ri.")
        cache.delete(_fail_key(key))  # muvaffaqiyatli kirish hisoblagichni nollaydi
        attrs["user"] = user
        return attrs


class StaffSerializer(serializers.ModelSerializer):
    """Do'kon xodimi (sotuvchi). Egasi yaratadi; o'chirilmaydi, bloklanadi (cheklar tarixi saqlanadi)."""

    password = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = User
        fields = ["id", "phone", "full_name", "role", "is_active", "date_joined", "password"]
        read_only_fields = ["role", "date_joined"]

    def validate_phone(self, value):
        phone = phone_field_value(value)
        if self.instance and self.instance.phone == phone:
            return phone
        if User.objects.filter(phone=phone).exists():
            raise serializers.ValidationError("Bu raqam bilan hisob allaqachon bor.")
        return phone

    def validate_password(self, value):
        try:
            password_validation.validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def validate(self, attrs):
        if not self.instance and not attrs.get("password"):
            raise serializers.ValidationError({"password": "Parolni kiriting."})
        if not self.instance and not attrs.get("full_name", "").strip():
            raise serializers.ValidationError({"full_name": "Ismni kiriting."})
        return attrs

    def create(self, data):
        return User.objects.create_user(
            phone=data["phone"],
            password=data["password"],
            full_name=data["full_name"].strip(),
            shop=self.context["request"].user.shop,
            role=User.Role.SELLER,
        )

    def update(self, user, data):
        password = data.pop("password", None)
        for attr, value in data.items():
            setattr(user, attr, value)
        if password:
            user.set_password(password)  # egasi sotuvchi parolini yangilashi mumkin
        user.save()
        return user
