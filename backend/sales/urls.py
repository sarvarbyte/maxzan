from rest_framework.routers import DefaultRouter

from .views import CustomerViewSet, DebtViewSet, SaleViewSet

router = DefaultRouter()
router.register("sales", SaleViewSet)
router.register("debts", DebtViewSet, basename="debt")
router.register("customers", CustomerViewSet)

urlpatterns = router.urls
