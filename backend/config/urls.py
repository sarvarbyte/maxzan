from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", lambda request: JsonResponse({"status": "ok"})),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("subscriptions.urls")),
    path("api/", include("insights.urls")),
    path("api/", include("advisor.urls")),
    path("api/", include("sales.urls")),
    path("api/", include("inventory.urls")),
]
