"""Payment filterlari."""

import django_filters

from apps.payments.models import Payment, PaymentMethod, PaymentStatus


class PaymentFilter(django_filters.FilterSet):
    branch = django_filters.NumberFilter(field_name="branch_id")
    group = django_filters.NumberFilter(field_name="group_id")
    student = django_filters.NumberFilter(field_name="student_id")
    method = django_filters.ChoiceFilter(choices=PaymentMethod.choices)
    status = django_filters.ChoiceFilter(choices=PaymentStatus.choices)
    payment_month = django_filters.NumberFilter()
    payment_year = django_filters.NumberFilter()
    date_from = django_filters.DateFilter(field_name="payment_date", lookup_expr="gte")
    date_to = django_filters.DateFilter(field_name="payment_date", lookup_expr="lte")

    class Meta:
        model = Payment
        fields = ["branch", "group", "student", "method", "status", "payment_month", "payment_year"]
