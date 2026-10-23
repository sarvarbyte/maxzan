from django.urls import path

from . import views

urlpatterns = [
    path("advice/", views.advice),
    path("advice/reorder/", views.reorder),
    path("advice/refresh/", views.refresh),
    path("advice/product-suggest/", views.product_suggest),
    path("advice/ask/", views.ask),
    path("advice/status/", views.status),
]
