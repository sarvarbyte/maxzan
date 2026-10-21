from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .models import User
from .serializers import LoginSerializer, RegisterSerializer, ShopSerializer, UserSerializer, tokens_for


def auth_response(user, status_code=status.HTTP_200_OK):
    return Response({"user": UserSerializer(user).data, **tokens_for(user)}, status=status_code)


@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    return auth_response(serializer.save(), status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    serializer = LoginSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    return auth_response(serializer.validated_data["user"])


@api_view(["GET"])
def me(request):
    return Response(UserSerializer(request.user).data)


@api_view(["GET", "PATCH"])
def shop_settings(request):
    shop = request.user.shop
    if request.method == "GET":
        return Response(ShopSerializer(shop).data)
    if request.user.role != User.Role.OWNER:
        raise PermissionDenied("Sozlamalarni faqat do'kon egasi o'zgartira oladi.")
    serializer = ShopSerializer(shop, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)
