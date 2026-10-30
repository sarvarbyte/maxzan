from rest_framework.routers import DefaultRouter

from .views import DebtViewSet, SaleViewSet

router = DefaultRouter()
router.register("sales", SaleViewSet)
router.register("debts", DebtViewSet, basename="debt")

urlpatterns = router.urls
