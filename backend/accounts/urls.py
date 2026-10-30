from django.urls import path
from rest_framework.routers import SimpleRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

urlpatterns = [
    path("register/", views.register),
    path("login/", views.login),
    path("refresh/", TokenRefreshView.as_view()),
    path("me/", views.me),
    path("shop/", views.shop_settings),
]

router = SimpleRouter()
router.register("staff", views.StaffViewSet, basename="staff")
urlpatterns += router.urls
