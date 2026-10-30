from django.db import models
from django.db.models import Count, F, Max, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.response import Response

from accounts.permissions import is_owner
from inventory.views import ShopScopedMixin

from . import services
from .models import Customer, Sale, SaleItem
from .serializers import CustomerSerializer, DebtSerializer, PayDebtSerializer, SaleSerializer


class SaleViewSet(
    ShopScopedMixin, mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    queryset = Sale.objects.select_related("warehouse").prefetch_related("items__variant__product")
    serializer_class = SaleSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        # Sotuvchi faqat o'z cheklarini ko'radi, egasi hammasini.
        if not is_owner(self.request.user):
            qs = qs.filter(created_by=self.request.user)
        return qs

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        sale = services.create_sale(
            shop=request.user.shop,
            warehouse=data["warehouse"],
            items=data["items"],
            user=request.user,
            payment=data.get("payment", Sale.Payment.CASH),
            discount=data.get("discount", 0),
            customer=data.get("customer"),
            customer_name=data.get("customer_name", ""),
            customer_phone=data.get("customer_phone", ""),
        )
        return Response(self.get_serializer(sale).data, status=status.HTTP_201_CREATED)


class DebtViewSet(viewsets.ReadOnlyModelViewSet):
    """Nasiyalar (FR-11). ?status=open (standart) | closed | all.

    Egasi ham, sotuvchi ham ko'radi va to'lov qabul qiladi: mijoz qarzini istalgan sotuvchiga to'lashi mumkin.
    Bu yerda tannarx yo'q, faqat sotuv summalari.
    """

    serializer_class = DebtSerializer
    pagination_class = None

    def get_queryset(self):
        qs = (services.credit_sales(self.request.user.shop)
              .select_related("warehouse", "created_by")
              .prefetch_related("payments__created_by", "items__variant__product"))
        status_ = self.request.query_params.get("status", "open") if self.action == "list" else "all"
        if status_ == "open":
            qs = qs.filter(remaining__gt=0)
        elif status_ == "closed":
            qs = qs.filter(remaining__lte=0)
        return qs.order_by("created_at", "id")  # eng eski qarz birinchi

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        sale = self.get_object()
        s = PayDebtSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.add_payment(sale=sale, user=request.user, **s.validated_data)
        fresh = (services.credit_sales(request.user.shop)
                 .prefetch_related("payments__created_by", "items__variant__product").get(pk=sale.pk))
        return Response(self.get_serializer(fresh).data, status=status.HTTP_201_CREATED)



class CustomerPermission(BasePermission):
    """Ko'rish va qo'shish: egasi va sotuvchi (kassada yangi mijoz). Tahrirlash: faqat egasi."""

    message = "Mijozni faqat do'kon egasi tahrirlay oladi."

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS or request.method == "POST":
            return True
        return is_owner(request.user)


class CustomerViewSet(ShopScopedMixin, mixins.ListModelMixin, mixins.CreateModelMixin, mixins.RetrieveModelMixin,
                      mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Mijozlar. ?search= (ism yoki telefon). O'chirish yo'q: savdo tarixi mijozga bog'langan."""

    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    permission_classes = [CustomerPermission]
    pagination_class = None

    def get_queryset(self):
        big = models.BigIntegerField()
        gross = (SaleItem.objects.filter(sale__customer=OuterRef("pk")).values("sale__customer")
                 .annotate(s=Sum(F("quantity") * F("unit_price"))).values("s"))
        discounts = (Sale.objects.filter(customer=OuterRef("pk")).values("customer")
                     .annotate(s=Sum("discount")).values("s"))
        qs = super().get_queryset().annotate(
            purchases=Count("sales", distinct=True),
            last_purchase=Max("sales__created_at"),
            spent=Coalesce(Subquery(gross, output_field=big), Value(0), output_field=big)
            - Coalesce(Subquery(discounts, output_field=big), Value(0), output_field=big),
        )
        if q := self.request.query_params.get("search", "").strip():
            digits = "".join(ch for ch in q if ch.isdigit())
            cond = Q(name__icontains=q)
            if len(digits) >= 3:
                cond |= Q(phone__contains=digits)
            qs = qs.filter(cond)
        return qs.order_by(F("last_purchase").desc(nulls_last=True), "name")

    def get_serializer_context(self):
        debts = {}
        for d in services.credit_sales(self.request.user.shop).filter(remaining__gt=0, customer__isnull=False):
            debts[d.customer_id] = debts.get(d.customer_id, 0) + d.remaining
        return {**super().get_serializer_context(), "debts": debts}

    @action(detail=True)
    def sales(self, request, pk=None):
        """Mijozning xaridlar tarixi (so'nggi 50 ta chek)."""
        customer = self.get_object()
        remaining = {d.id: d.remaining for d in services.credit_sales(request.user.shop).filter(customer=customer)}
        sales = (customer.sales.select_related("warehouse")
                 .prefetch_related("items__variant__product").order_by("-created_at", "-id")[:50])
        return Response([
            {
                "id": s.id,
                "created_at": s.created_at,
                "payment": s.payment,
                "payment_label": s.get_payment_display(),
                "total": s.total,
                "remaining": remaining.get(s.id),
                "items": [{"label": str(i.variant), "quantity": i.quantity} for i in s.items.all()],
            }
            for s in sales
        ])
