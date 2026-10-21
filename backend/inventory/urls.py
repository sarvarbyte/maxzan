from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("warehouses", views.WarehouseViewSet)
router.register("categories", views.CategoryViewSet)
router.register("products", views.ProductViewSet)
router.register("receipts", views.ReceiptViewSet)
router.register("movements", views.StockMovementViewSet)
router.register("transfers", views.TransferViewSet)

urlpatterns = [
    path("stock/adjust/", views.stock_adjust),
    path("", include(router.urls)),
]
