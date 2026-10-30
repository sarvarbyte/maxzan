from datetime import date, timedelta

from django.http import HttpResponse

from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsOwner, hide_costs, is_owner
from inventory.models import Product, Warehouse

from . import analytics


def warehouse_param(request):
    wid = request.query_params.get("warehouse")
    if not wid:
        return None
    try:
        return Warehouse.objects.get(shop=request.user.shop, pk=wid)
    except (Warehouse.DoesNotExist, ValueError):
        raise ValidationError("Ombor topilmadi.")


def date_param(request, name, default: date) -> date:
    raw = request.query_params.get(name)
    if not raw:
        return default
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise ValidationError(f"{name}: sana YYYY-MM-DD ko'rinishida bo'lsin.")


@api_view(["GET"])
def dashboard(request):
    days = min(max(int(request.query_params.get("days", 14)), 7), 90)
    data = analytics.dashboard(request.user.shop, warehouse_param(request), days)
    if not is_owner(request.user):
        # Sotuvchi: tushum ko'rinadi, foyda va tannarxdan hisoblangan summalar yashiriladi.
        data = hide_costs(data)
        data["stale"]["top"] = []
        data["attention"] = [a for a in data["attention"] if a["kind"] in ("low", "credit")]
    return Response(data)


@api_view(["GET"])
@permission_classes([IsOwner])
def stale(request):
    shop = request.user.shop
    items = analytics.stale_items(shop, warehouse_param(request))
    risky = [i for i in items if i.level != "watch"]
    return Response(
        {
            "summary": {
                "count": len(risky),
                "value": sum(i.value for i in risky),
                "past_season": sum(1 for i in items if i.season_state == "past"),
                "watch": len(items) - len(risky),
            },
            "rules": {"medium_days": shop.stale_medium_days, "high_days": shop.stale_high_days},
            "items": [analytics.serialize_stale(i) for i in items],
        }
    )


class DiscountSerializer(serializers.Serializer):
    product = serializers.IntegerField()
    discount = serializers.IntegerField(min_value=0, max_value=90)


@api_view(["POST"])
@permission_classes([IsOwner])
def apply_discount(request):
    """Astatka tavsiyasi: tovarga chegirma qo'yish (0 = olib tashlash)."""
    s = DiscountSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    try:
        product = Product.objects.get(shop=request.user.shop, pk=s.validated_data["product"])
    except Product.DoesNotExist:
        raise ValidationError("Tovar topilmadi.")
    product.discount_percent = s.validated_data["discount"]
    product.save(update_fields=["discount_percent", "updated_at"])
    return Response({"product": product.id, "discount_percent": product.discount_percent,
                     "final_price": product.final_price})


@api_view(["GET"])
@permission_classes([IsOwner])
def report(request):
    today = timezone.localdate()
    start = date_param(request, "from", today.replace(day=1))
    end = date_param(request, "to", today)
    if start > end:
        raise ValidationError("Boshlanish sanasi tugash sanasidan keyin bo'lmasin.")
    if (end - start) > timedelta(days=366):
        raise ValidationError("Davr bir yildan oshmasin.")
    return Response(analytics.report(request.user.shop, start, end, warehouse_param(request)))


def report_range(request):
    today = timezone.localdate()
    start = date_param(request, "from", today.replace(day=1))
    end = date_param(request, "to", today)
    if start > end:
        raise ValidationError("Boshlanish sanasi tugash sanasidan keyin bo'lmasin.")
    if (end - start) > timedelta(days=366):
        raise ValidationError("Davr bir yildan oshmasin.")
    return start, end


@api_view(["GET"])
@permission_classes([IsOwner])
def report_xlsx(request):
    """Hisobotni Excel (.xlsx) qilib yuklab beradi (FR-12)."""
    from .xlsx import build_report_xlsx

    start, end = report_range(request)
    content = build_report_xlsx(request.user.shop, start, end, warehouse_param(request))
    response = HttpResponse(content, content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    response["Content-Disposition"] = f'attachment; filename="maxzan-hisobot-{start}_{end}.xlsx"'
    return response


@api_view(["GET"])
@permission_classes([IsOwner])
def report_pdf(request):
    """Hisobotni Maxzan uslubidagi PDF qilib yuklab beradi."""
    from .pdf import build_report_pdf

    today = timezone.localdate()
    start = date_param(request, "from", today.replace(day=1))
    end = date_param(request, "to", today)
    if start > end:
        raise ValidationError("Boshlanish sanasi tugash sanasidan keyin bo'lmasin.")
    if (end - start) > timedelta(days=366):
        raise ValidationError("Davr bir yildan oshmasin.")
    pdf = build_report_pdf(request.user.shop, start, end, warehouse_param(request))
    response = HttpResponse(pdf, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="maxzan-hisobot-{start}_{end}.pdf"'
    return response
