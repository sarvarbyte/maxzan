from django.contrib.auth import authenticate, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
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
        fields = ["id", "name", "low_stock_threshold"]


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


class LoginSerializer(serializers.Serializer):
    phone = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        try:
            phone = normalize_phone(attrs["phone"])
        except DjangoValidationError:
            phone = None
        user = phone and authenticate(self.context.get("request"), phone=phone, password=attrs["password"])
        if not user:
            raise serializers.ValidationError("Telefon raqam yoki parol noto'g'ri.")
        attrs["user"] = user
        return attrs
