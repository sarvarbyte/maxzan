from django.core.management.base import BaseCommand, CommandError

from accounts.models import User, normalize_phone
from subscriptions import plans
from subscriptions.models import Subscription


class Command(BaseCommand):
    help = "Biznes tarifini o'rnatadi: set_plan +998901112233 pro --trial (sinovni qaytadan 14 kun qiladi)"

    def add_arguments(self, parser):
        parser.add_argument("phone")
        parser.add_argument("plan", choices=plans.PLAN_ORDER)
        parser.add_argument("--trial", action="store_true", help="sinov holatida, yangi 14 kun bilan")

    def handle(self, phone, plan, trial, **opts):
        user = User.objects.filter(phone=normalize_phone(phone)).select_related("shop").first()
        if not user or not user.shop:
            raise CommandError("Bunday foydalanuvchi yoki biznes topilmadi.")
        sub = Subscription.for_shop(user.shop)
        if trial:
            for k, v in Subscription.trial_defaults().items():
                setattr(sub, k, v)
        else:
            sub.status = Subscription.Status.ACTIVE
        sub.plan = plan
        sub.save()
        self.stdout.write(self.style.SUCCESS(f"{user.shop}: {sub}"))
