from django.urls import path

from . import views

urlpatterns = [
    path("subscription/", views.current),
    path("subscription/change/", views.change),
]
