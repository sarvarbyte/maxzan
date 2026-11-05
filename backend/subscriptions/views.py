from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from accounts.models import User

from . import plans, services
from .models import Subscription


@api_view(["GET"])
def current(request):
    return Response(services.serialize(request.user.shop))


class ChangeSerializer(serializers.Serializer):
    plan = serializers.ChoiceField(choices=plans.PLAN_ORDER, error_messages={"invalid_choice": "Bunday tarif yo'q."})


@api_view(["POST"])
def change(request):
    """Demo: to'lovsiz tarif almashtirish. Ma'lumot o'chirilmaydi, faqat limitdan ortig'ini qo'shish bloklanadi."""
    if request.user.role != User.Role.OWNER:
        raise PermissionDenied("Tarifni faqat do'kon egasi o'zgartira oladi.")
    s = ChangeSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    sub = Subscription.for_shop(request.user.shop)
    sub.plan = s.validated_data["plan"]
    sub.status = Subscription.Status.ACTIVE
    sub.started_at = timezone.now()
    sub.save(update_fields=["plan", "status", "started_at"])
    return Response(services.serialize(request.user.shop))
