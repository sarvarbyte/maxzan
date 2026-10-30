from django.db.models import Exists, OuterRef, Prefetch, Q, Sum
from django.db.models.deletion import ProtectedError
from django.db.models.functions import Coalesce
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsOwner, IsOwnerOrReadOnly
from insights.analytics import product_sales_series, stale_items
from insights.views import warehouse_param

from . import services
from .models import Category, Product, Receipt, StockMovement, Transfer, Variant, Warehouse
from .serializers import (
    CategorySerializer,
    ProductSerializer,
    ReceiptSerializer,
    StockAdjustSerializer,
    StockMovementSerializer,
    TransferSerializer,
    WarehouseSerializer,
)


class ShopScopedMixin:
    """Har bir so'rov faqat foydalanuvchining o'z biznesi ma'lumotlarini ko'radi."""

    def get_queryset(self):
        return super().get_queryset().filter(shop=self.request.user.shop)

    def perform_create(self, serializer):
        serializer.save(shop=self.request.user.shop)

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError:
            raise ValidationError("Bu yozuvga bog'liq ma'lumotlar bor, uni o'chirib bo'lmaydi.")


class WarehouseViewSet(ShopScopedMixin, viewsets.ModelViewSet):
    queryset = Warehouse.objects.all()
    serializer_class = WarehouseSerializer
    permission_classes = [IsOwnerOrReadOnly]
    pagination_class = None


class CategoryViewSet(ShopScopedMixin, viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsOwnerOrReadOnly]
    pagination_class = None


class ProductViewSet(ShopScopedMixin, viewsets.ModelViewSet):
    """Tovarlar. Filtrlar: ?search=, ?category=, ?season=, ?warehouse=, ?status=ok|low|out|stale, ?archived=1"""

    queryset = Product.objects.all()
    serializer_class = ProductSerializer
    # Sotuvchi tovarlarni ko'radi (tannarxsiz), lekin qo'sha, o'zgartira yoki o'chira olmaydi.
    permission_classes = [IsOwnerOrReadOnly]

    def get_warehouse(self):
        return warehouse_param(self.request)

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "warehouse": self.get_warehouse()}

    def get_queryset(self):
        shop = self.request.user.shop
        params = self.request.query_params
        threshold = shop.low_stock_threshold
        warehouse = self.get_warehouse()
        stock_filter = Q(stocks__warehouse=warehouse) if warehouse else Q()
        total_filter = Q(variants__stocks__warehouse=warehouse) if warehouse else Q()

        low_variants = (
            Variant.objects.filter(product=OuterRef("pk"))
            .annotate(q=Coalesce(Sum("stocks__quantity", filter=stock_filter), 0))
            .filter(q__lte=threshold)
        )
        qs = (
            super()
            .get_queryset()
            .select_related("category", "shop")
            .prefetch_related(Prefetch("variants", queryset=Variant.objects.prefetch_related("stocks")))
            .annotate(
                total_qty=Coalesce(Sum("variants__stocks__quantity", filter=total_filter), 0),
                has_low=Exists(low_variants),
            )
            .order_by("-created_at", "-id")
        )

        if self.action == "list":
            qs = qs.filter(is_active=params.get("archived") != "1")
        if search := params.get("search", "").strip():
            qs = qs.filter(
                Q(name__icontains=search) | Q(sku__icontains=search) | Q(variants__barcode=search)
            ).distinct()
        if category := params.get("category"):
            qs = qs.filter(category_id=category)
        if season := params.get("season"):
            qs = qs.filter(season=season)
        match params.get("status"):
            case "out":
                qs = qs.filter(total_qty=0)
            case "low":
                qs = qs.filter(total_qty__gt=0, has_low=True)
            case "ok":
                qs = qs.filter(total_qty__gt=0, has_low=False)
            case "stale":
                ids = [i.product.id for i in stale_items(shop, warehouse) if i.level != "watch"]
                qs = qs.filter(id__in=ids)
        return qs

    @action(detail=True)
    def sales(self, request, pk=None):
        """Tovarning kunlik savdosi (?days=30)."""
        days = min(max(int(request.query_params.get("days", 30)), 7), 180)
        return Response(product_sales_series(self.get_object(), days, self.get_warehouse()))

    def perform_create(self, serializer):
        serializer.save()

    def perform_destroy(self, product):
        # Tarixi bor tovar o'chirilmaydi, arxivlanadi.
        if StockMovement.objects.filter(variant__product=product).exists():
            product.is_active = False
            product.save(update_fields=["is_active"])
        else:
            product.delete()


class ReceiptViewSet(
    ShopScopedMixin, mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    queryset = Receipt.objects.select_related("warehouse").prefetch_related("items__variant__product")
    serializer_class = ReceiptSerializer
    permission_classes = [IsOwner]  # kirimda tannarx bor

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        receipt = services.create_receipt(
            shop=request.user.shop,
            warehouse=data["warehouse"],
            items=data["items"],
            user=request.user,
            supplier=data.get("supplier", ""),
            note=data.get("note", ""),
        )
        return Response(self.get_serializer(receipt).data, status=status.HTTP_201_CREATED)


class StockMovementViewSet(ShopScopedMixin, viewsets.ReadOnlyModelViewSet):
    """Harakatlar tarixi. Filtrlar: ?product=, ?variant=, ?warehouse="""

    queryset = StockMovement.objects.select_related("variant__product", "warehouse")
    serializer_class = StockMovementSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        if product := params.get("product"):
            qs = qs.filter(variant__product_id=product)
        if variant := params.get("variant"):
            qs = qs.filter(variant_id=variant)
        if warehouse := params.get("warehouse"):
            qs = qs.filter(warehouse_id=warehouse)
        return qs


@api_view(["POST"])
@permission_classes([IsOwner])
def stock_adjust(request):
    """Sanashdan keyin variant qoldig'ini aniq songa keltirish."""
    serializer = StockAdjustSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    services.set_stock(user=request.user, **serializer.validated_data)
    return Response({"quantity": serializer.validated_data["quantity"]})


class TransferViewSet(
    ShopScopedMixin, mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    queryset = Transfer.objects.select_related("source", "target").prefetch_related("items__variant__product")
    serializer_class = TransferSerializer
    permission_classes = [IsOwner]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        transfer = services.create_transfer(
            shop=request.user.shop, source=data["source"], target=data["target"], items=data["items"],
            user=request.user, note=data.get("note", ""),
        )
        return Response(self.get_serializer(transfer).data, status=status.HTTP_201_CREATED)
