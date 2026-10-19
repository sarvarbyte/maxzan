from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .serializers import LoginSerializer, RegisterSerializer, UserSerializer, tokens_for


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
