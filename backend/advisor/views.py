from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from accounts.models import User
from accounts.permissions import IsOwner
from insights.views import warehouse_param

from . import llm, services
from .models import Advice, AdviceRun


class AskThrottle(UserRateThrottle):
    """Tekin AI limitlarini tejash: bitta foydalanuvchi daqiqasiga ko'pi bilan 10 ta savol."""

    rate = "10/min"


def _run(shop, kind):
    r = AdviceRun.objects.filter(shop=shop, kind=kind).first()
    if not r:
        return None
    return {"ok": r.ok, "provider": r.provider, "finished_at": r.finished_at, "summary": r.summary}


@api_view(["GET"])
@permission_classes([IsOwner])
def advice(request):
    """Fonda tayyorlangan tavsiyalar. Eskirgan bo'lsa, javobni kuttirmasdan fonda yangilanadi."""
    shop = request.user.shop
    services.refresh_in_background(shop.id)
    stale = {
        a.product_id: {"action": a.action, "discount": a.discount, "target": a.target, "text": a.text,
                       "provider": a.provider, "updated_at": a.created_at}
        for a in Advice.objects.filter(shop=shop, kind=Advice.Kind.STALE)
    }
    return Response({"stale": stale, "runs": {"stale": _run(shop, "stale"), "reorder": _run(shop, "reorder")},
                     "ai_enabled": bool(llm.configured_providers())})


@api_view(["GET"])
@permission_classes([IsOwner])
def reorder(request):
    shop = request.user.shop
    plan = services.reorder_plan(shop, warehouse_param(request))
    run = _run(shop, "reorder")
    summary = run["summary"] if run and run["summary"] else services._reorder_rule_summary(plan)
    return Response({"lead_days": services.LEAD_DAYS, "cover_days": services.COVER_DAYS, "items": plan,
                     "summary": summary, "source": (run or {}).get("provider") or "rule"})


@api_view(["POST"])
def refresh(request):
    if request.user.role != User.Role.OWNER:
        raise PermissionDenied("Faqat do'kon egasi yangilay oladi.")
    started = services.refresh_in_background(request.user.shop.id, force=True)
    return Response({"started": started}, status=202)


class SuggestSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)


@api_view(["POST"])
@permission_classes([IsOwner])
@throttle_classes([AskThrottle])
def product_suggest(request):
    s = SuggestSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    return Response(services.suggest_product(request.user.shop, s.validated_data["name"]))


class AskSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=500)
    history = serializers.ListField(child=serializers.DictField(), required=False, default=list)
    page = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")


@api_view(["POST"])
@permission_classes([IsOwner])  # kontekstda foyda va tannarx bor
@throttle_classes([AskThrottle])
def ask(request):
    s = AskSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    return Response(services.ask(request.user.shop, d["question"], d["history"], d["page"]))


@api_view(["GET"])
def status(request):
    return Response({"providers": llm.provider_status(), "runs": {
        "stale": _run(request.user.shop, "stale"), "reorder": _run(request.user.shop, "reorder")}})
