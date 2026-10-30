# Mijozlar: model, Sale.customer va mavjud savdolardagi mijozlarni ko'chirish.

import django.db.models.deletion
import django.utils.timezone
from django.db import migrations, models


def copy_customers(apps, schema_editor):
    """Eski savdolardagi customer_name/customer_phone dan mijoz kartochkalarini yaratadi va bog'laydi."""
    Sale = apps.get_model("sales", "Sale")
    Customer = apps.get_model("sales", "Customer")
    cache = {}
    for sale in Sale.objects.exclude(customer_name="", customer_phone="").order_by("created_at", "id").iterator():
        phone = (sale.customer_phone or "").strip()
        key = (sale.shop_id, phone) if phone else (sale.shop_id, "", sale.customer_name.strip().lower())
        customer = cache.get(key)
        if customer is None:
            customer = Customer.objects.create(
                shop_id=sale.shop_id, name=sale.customer_name.strip() or phone, phone=phone,
                created_at=sale.created_at,
            )
            cache[key] = customer
        sale.customer_id = customer.id
        sale.save(update_fields=["customer"])


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0002_shop_season_months_shop_stale_high_days_and_more"),
        ("sales", "0002_debtpayment"),
    ]

    operations = [
        migrations.CreateModel(
            name="Customer",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=120, verbose_name="ism")),
                ("phone", models.CharField(blank=True, max_length=13, verbose_name="telefon")),
                ("note", models.CharField(blank=True, max_length=255, verbose_name="izoh")),
                ("created_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("shop", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="customers",
                                           to="accounts.shop")),
            ],
            options={
                "verbose_name": "mijoz",
                "verbose_name_plural": "mijozlar",
                "ordering": ["name", "id"],
                "constraints": [
                    models.UniqueConstraint(condition=models.Q(("phone", ""), _negated=True),
                                            fields=("shop", "phone"), name="unique_customer_phone_per_shop"),
                ],
            },
        ),
        migrations.AddField(
            model_name="sale",
            name="customer",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT,
                                    related_name="sales", to="sales.customer"),
        ),
        migrations.RunPython(copy_customers, migrations.RunPython.noop),
    ]
