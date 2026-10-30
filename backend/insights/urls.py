from django.urls import path

from . import views

urlpatterns = [
    path("dashboard/", views.dashboard),
    path("stale/", views.stale),
    path("stale/discount/", views.apply_discount),
    path("reports/", views.report),
    path("reports/pdf/", views.report_pdf),
    path("reports/xlsx/", views.report_xlsx),
]
