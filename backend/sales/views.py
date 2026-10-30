from rest_framework import mixins, status, viewsets
from rest_framework.response import Response

from accounts.permissions import is_owner
from inventory.views import ShopScopedMixin

from . import services
from .models import Sale
from .serializers import SaleSerializer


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
