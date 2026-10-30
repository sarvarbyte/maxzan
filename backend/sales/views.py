from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import is_owner
from inventory.views import ShopScopedMixin

from . import services
from .models import Sale
from .serializers import DebtSerializer, PayDebtSerializer, SaleSerializer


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
