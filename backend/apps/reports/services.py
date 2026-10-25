"""Hisobot servislari — kunlik, oylik, filial, guruh hisobotlari."""

import logging
from datetime import date
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncMonth

logger = logging.getLogger(__name__)

_MONTHS_UZ = ["", "Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"]


def _month_series(n=12):
    """Oxirgi n oy (eng eskisi birinchi) — [(year, month, label), ...]."""
    today = date.today()
    out = []
    for i in range(n - 1, -1, -1):
        y, m = today.year, today.month - i
        while m <= 0:
            m += 12
            y -= 1
        out.append((y, m, f"{_MONTHS_UZ[m]} {str(y)[2:]}"))
    return out


def _month_series_between(d_from, d_to):
    out = []
    y, m = d_from.year, d_from.month
    while (y, m) <= (d_to.year, d_to.month):
        out.append((y, m, f"{_MONTHS_UZ[m]} {str(y)[2:]}"))
        m += 1
        if m > 12:
            m, y = 1, y + 1
        if len(out) > 36:
            break
    return out


def get_owner_analytics(branch_id=None, months=12, date_from=None, date_to=None) -> dict:
    """Power BI uslubidagi analitik panel uchun — vaqt qatorlari, taqsimotlar, funnel, MoM delta."""
    from apps.students.models import Student, StudentStatus
    from apps.groups.models import Group, GroupStatus
    from apps.payments.models import Payment, PaymentStatus, PaymentMethod
    from apps.expenses.models import Expense, ExpenseStatus, ExpenseCategory
    from apps.attendance.models import Attendance, AttendanceStatus
    from apps.leads.models import Lead, LeadStatus
    from apps.employees.models import Employee, EmployeeStatus
    from apps.billing.models import Invoice, OPEN_STATUSES
    from apps.payroll.models import Salary
    from apps.payments.services import get_student_balances
    from apps.users.models import UserRole
    from django.db.models.functions import ExtractIsoWeekDay

    today = date.today()
    months = max(3, min(int(months or 12), 24))
    if date_from and date_to:
        if date_from > date_to:  # foydalanuvchi teskari kiritsa — almashtiramiz
            date_from, date_to = date_to, date_from
        series = _month_series_between(date_from, date_to)
        if not series:  # bo'sh bo'lsa — oddiy oylik oynaga qaytamiz
            series = _month_series(months)
    else:
        series = _month_series(months)
    start = date(series[0][0], series[0][1], 1)

    # Taqqoslash uchun oldingi (bir xil uzunlikdagi) oyna
    pm0, py0 = series[0][1] - 1, series[0][0]
    if pm0 < 1:
        pm0, py0 = 12, py0 - 1
    prev_series = []
    yy, mm = py0, pm0
    for _ in range(len(series)):
        prev_series.append((yy, mm))
        mm -= 1
        if mm < 1:
            mm, yy = 12, yy - 1
    prev_series.reverse()
    fetch_start = date(prev_series[0][0], prev_series[0][1], 1)

    def bf(qs):  # branch filter
        return qs.filter(branch_id=branch_id) if branch_id else qs

    present_st = [AttendanceStatus.PRESENT, AttendanceStatus.LATE]

    # ── Oylik moliya trendi (tushum/xarajat/foyda) ──
    inc_by_m = {
        (r["m"].year, r["m"].month): float(r["s"] or 0)
        for r in bf(Payment.objects.filter(status=PaymentStatus.CONFIRMED, payment_date__gte=fetch_start))
        .annotate(m=TruncMonth("payment_date")).values("m").annotate(s=Sum("amount"))
    }
    exp_by_m = {
        (r["m"].year, r["m"].month): float(r["s"] or 0)
        for r in bf(Expense.objects.filter(status=ExpenseStatus.PAID, date__gte=fetch_start))
        .annotate(m=TruncMonth("date")).values("m").annotate(s=Sum("amount"))
    }
    enroll_by_m = {
        (r["m"].year, r["m"].month): r["c"]
        for r in bf(Student.objects.filter(enrollment_date__gte=fetch_start))
        .annotate(m=TruncMonth("enrollment_date")).values("m").annotate(c=Count("id"))
    }
    att_by_m = {}
    for r in (bf(Attendance.objects.filter(lesson_date__gte=fetch_start))
              .annotate(m=TruncMonth("lesson_date")).values("m")
              .annotate(total=Count("id"), present=Count("id", filter=Q(status__in=present_st)))):
        att_by_m[(r["m"].year, r["m"].month)] = (r["total"], r["present"])

    trend, enrollment, attendance_trend = [], [], []
    for y, m, label in series:
        inc = inc_by_m.get((y, m), 0)
        exp = exp_by_m.get((y, m), 0)
        trend.append({"month": label, "income": round(inc), "expense": round(exp), "profit": round(inc - exp)})
        enrollment.append({"month": label, "new": enroll_by_m.get((y, m), 0)})
        tot, pres = att_by_m.get((y, m), (0, 0))
        attendance_trend.append({"month": label, "rate": round(pres / tot * 100, 1) if tot else 0})

    # ── To'lov usullari (joriy oy) ──
    cur_pay = bf(Payment.objects.filter(status=PaymentStatus.CONFIRMED,
                                        payment_date__year=today.year, payment_date__month=today.month))
    income_by_method = []
    for method, mlabel in PaymentMethod.choices:
        amt = float(cur_pay.filter(method=method).aggregate(s=Sum("amount"))["s"] or 0)
        if amt > 0:
            income_by_method.append({"name": mlabel, "value": round(amt)})

    # ── Taqsimotlar ──
    students = bf(Student.objects.all())
    status_dist = [
        {"name": lbl, "value": students.filter(status=val).count(), "key": val}
        for val, lbl in StudentStatus.choices
        if students.filter(status=val).count() > 0
    ]
    gender_dist = [
        {"name": "O'g'il", "value": students.filter(gender="M").count()},
        {"name": "Qiz", "value": students.filter(gender="F").count()},
    ]
    # Yosh taqsimoti (2,3,4,5,boshqa) — faol/sinov bolalar
    active_qs = students.filter(status__in=[StudentStatus.ACTIVE, StudentStatus.TRIAL]).exclude(birth_date=None)
    age_counts = {2: 0, 3: 0, 4: 0, 5: 0, "boshqa": 0}
    for bd in active_qs.values_list("birth_date", flat=True):
        a = today.year - bd.year - ((today.month, today.day) < (bd.month, bd.day))
        age_counts[a if a in age_counts else "boshqa"] += 1
    age_dist = [{"name": f"{k} yosh" if k != "boshqa" else "Boshqa", "value": v}
                for k, v in age_counts.items() if v > 0]

    # ── Lead funnel (aktiv pipeline) ──
    pipeline = [
        LeadStatus.NEW, LeadStatus.CONTACTED, LeadStatus.MEETING_SCHEDULED,
        LeadStatus.VISITED, LeadStatus.TRIAL_SCHEDULED, LeadStatus.TRIAL_ATTENDED,
        LeadStatus.CONTRACT_READY, LeadStatus.CONVERTED,
    ]
    lead_counts = {r["status"]: r["c"] for r in Lead.objects.values("status").annotate(c=Count("id"))}
    lead_labels = dict(LeadStatus.choices)
    lead_funnel = [{"name": lead_labels[s], "value": lead_counts.get(s, 0)} for s in pipeline]

    # ── Eng band guruhlar (to'ldirilganlik) ──
    top_groups = []
    for g in (bf(Group.objects.filter(status=GroupStatus.ACTIVE)).select_related("branch")[:40]):
        cnt = Student.objects.filter(group=g, status=StudentStatus.ACTIVE).count()
        cap = g.capacity or 0
        top_groups.append({
            "name": g.name, "students": cnt, "capacity": cap,
            "occupancy": round(cnt / cap * 100) if cap else 0,
            "revenue": round(float(g.monthly_fee or 0) * cnt),
        })
    top_groups.sort(key=lambda x: x["occupancy"], reverse=True)
    top_groups = top_groups[:8]

    # ── KPI + MoM delta ──
    def month_bounds(offset):
        m = today.month - offset
        y = today.year
        while m <= 0:
            m += 12
            y -= 1
        return y, m

    cy, cm = month_bounds(0)
    py, pm = month_bounds(1)

    def sum_income(y, m):
        return float(bf(Payment.objects.filter(status=PaymentStatus.CONFIRMED,
                    payment_date__year=y, payment_date__month=m)).aggregate(s=Sum("amount"))["s"] or 0)

    def sum_expense(y, m):
        return float(bf(Expense.objects.filter(status=ExpenseStatus.PAID,
                    date__year=y, date__month=m)).aggregate(s=Sum("amount"))["s"] or 0)

    inc_c, inc_p = sum_income(cy, cm), sum_income(py, pm)
    exp_c, exp_p = sum_expense(cy, cm), sum_expense(py, pm)
    active_now = students.filter(status=StudentStatus.ACTIVE).count()

    balances = get_student_balances()
    scoped_ids = set(students.filter(status=StudentStatus.ACTIVE).values_list("id", flat=True))
    total_debt = float(sum(b for sid, b in balances.items() if b > 0 and sid in scoped_ids))
    debtor_count = sum(1 for sid, b in balances.items() if b > 0 and sid in scoped_ids)

    att_c = att_by_m.get((cy, cm), (0, 0))
    att_p = att_by_m.get((py, pm), (0, 0))
    att_rate_c = round(att_c[1] / att_c[0] * 100, 1) if att_c[0] else 0
    att_rate_p = round(att_p[1] / att_p[0] * 100, 1) if att_p[0] else 0

    def delta(cur, prev):
        if not prev:
            return None
        return round((cur - prev) / prev * 100, 1)

    # o'tgan oyga nisbatan faol bolalar o'zgarishi (yangi qabul - ketgan)
    new_c = enroll_by_m.get((cy, cm), 0)
    left_c = bf(Student.objects.filter(status=StudentStatus.LEFT, left_date__year=cy, left_date__month=cm)).count()
    kpis = {
        "income": {"value": round(inc_c), "delta": delta(inc_c, inc_p)},
        "profit": {"value": round(inc_c - exp_c), "delta": delta(inc_c - exp_c, inc_p - exp_p)},
        "active_students": {"value": active_now, "delta": (new_c - left_c) or None},
        "attendance": {"value": att_rate_c, "delta": round(att_rate_c - att_rate_p, 1) if att_p[0] else None},
        "debt": {"value": round(total_debt), "debtor_count": debtor_count},
    }

    # ── Item 4: sparkline qatorlari (KPI kartalari ichida mini-grafik) ──
    run = 0
    spark_students = []
    for e in enrollment:
        run += e["new"]
        spark_students.append(run)
    sparklines = {
        "income": [t["income"] for t in trend],
        "profit": [t["profit"] for t in trend],
        "attendance": [x["rate"] for x in attendance_trend],
        "students": spark_students,
    }

    # ── Item 8: qo'shimcha biznes metrikalari ──
    active_teachers = Employee.objects.filter(
        status=EmployeeStatus.ACTIVE,
        user__role__in=[UserRole.TEACHER, UserRole.ASSISTANT_TEACHER],
        **({"branch_id": branch_id} if branch_id else {}),
    ).count()
    grp_qs = bf(Group.objects.filter(status=GroupStatus.ACTIVE))
    total_cap = grp_qs.aggregate(s=Sum("capacity"))["s"] or 0
    in_groups = bf(Student.objects.filter(status=StudentStatus.ACTIVE, group__isnull=False)).count()
    pay_cnt = cur_pay.count()
    leads_all = Lead.objects.exclude(status__in=[LeadStatus.ARCHIVED])
    leads_total = leads_all.count()
    leads_conv = leads_all.filter(status=LeadStatus.CONVERTED).count()
    active_plus_left = active_now + left_c
    metrics = {
        "churn": round(left_c / active_plus_left * 100, 1) if active_plus_left else 0,
        "conversion": round(leads_conv / leads_total * 100, 1) if leads_total else 0,
        "avg_check": round(inc_c / pay_cnt) if pay_cnt else 0,
        "teacher_load": round(active_now / active_teachers, 1) if active_teachers else 0,
        "avg_occupancy": round(in_groups / total_cap * 100) if total_cap else 0,
        "new_this_month": new_c,
        "left_this_month": left_c,
    }

    # ── Item 10: keyingi oy tushumi prognozi (oxirgi 3 oy o'rtachasi) ──
    recent_inc = [t["income"] for t in trend[-3:] if t["income"] > 0]
    nm2, ny2 = today.month + 1, today.year
    if nm2 > 12:
        nm2, ny2 = 1, ny2 + 1
    forecast = {
        "month": f"{_MONTHS_UZ[nm2]} {str(ny2)[2:]}",
        "income": round(sum(recent_inc) / len(recent_inc)) if recent_inc else 0,
    }

    # ── Item 9: avtomatik insights (qoidaga asoslangan) ──
    insights = []
    di = kpis["income"]["delta"]
    if di is not None and abs(di) >= 5:
        insights.append({"tone": "good" if di > 0 else "bad",
                         "text": f"Tushum o'tgan oyga nisbatan {'+' if di > 0 else ''}{di}% {'oshdi' if di > 0 else 'kamaydi'}"})
    if inc_c - exp_c < 0:
        insights.append({"tone": "bad", "text": f"Bu oy zarar: {abs(round(inc_c - exp_c)):,} so'm".replace(",", " ")})
    full_groups = [g for g in top_groups if g["occupancy"] >= 90]
    if full_groups:
        insights.append({"tone": "info", "text": f"{len(full_groups)} guruh deyarli to'ldi ({full_groups[0]['name']})"})
    low_occ = [g for g in top_groups if g["occupancy"] < 40]
    if len(low_occ) >= 2:
        insights.append({"tone": "warning", "text": f"{len(low_occ)} guruh kam to'ldirilgan (<40%)"})
    if debtor_count > 0:
        insights.append({"tone": "warning", "text": f"{debtor_count} ta qarzdor — jami {round(total_debt):,} so'm".replace(",", " ")})
    if metrics["conversion"] and leads_total >= 5:
        insights.append({"tone": "good" if metrics["conversion"] >= 30 else "info",
                         "text": f"Lead konversiyasi {metrics['conversion']}% ({leads_conv}/{leads_total})"})
    if metrics["churn"] >= 10:
        insights.append({"tone": "bad", "text": f"Ketish (churn) yuqori: {metrics['churn']}%"})

    # ══════════════════ 1-daraja ══════════════════
    # Xarajat kategoriya bo'yicha (joriy oy)
    cat_labels = dict(ExpenseCategory.choices)
    expense_by_category = sorted(
        [{"name": cat_labels.get(r["category"], r["category"]), "value": round(float(r["s"] or 0))}
         for r in bf(Expense.objects.filter(status=ExpenseStatus.PAID, date__year=cy, date__month=cm))
         .values("category").annotate(s=Sum("amount")) if r["s"]],
        key=lambda x: x["value"], reverse=True,
    )

    # Yig'ilish darajasi (kutilgan vs yig'ilgan) — joriy oy
    expected_month = 0.0
    for s in students.filter(status=StudentStatus.ACTIVE).select_related("group"):
        fee = float(s.group.monthly_fee) if s.group else 0.0
        net = max(0.0, fee * (1 - float(s.discount_percent) / 100) - float(s.scholarship_amount or 0))
        expected_month += net
    collection = {
        "expected": round(expected_month), "collected": round(inc_c),
        "rate": round(inc_c / expected_month * 100, 1) if expected_month else 0,
    }

    # Qarzdorlik yoshi (aging) — ochiq hisob-fakturalardan
    aging = {"0-30": 0.0, "31-60": 0.0, "61-90": 0.0, "90+": 0.0}
    inv_qs = Invoice.objects.filter(status__in=OPEN_STATUSES)
    if branch_id:
        inv_qs = inv_qs.filter(branch_id=branch_id)
    for inv in inv_qs.only("total", "paid_amount", "due_date"):
        bal = float(inv.total) - float(inv.paid_amount)
        if bal <= 0:
            continue
        days = (today - inv.due_date).days if inv.due_date else 0
        if days <= 30:
            aging["0-30"] += bal
        elif days <= 60:
            aging["31-60"] += bal
        elif days <= 90:
            aging["61-90"] += bal
        else:
            aging["90+"] += bal
    debt_aging = [{"name": k, "value": round(v)} for k, v in aging.items()]

    # Maosh ulushi — joriy oyda maosh hali hisoblanmagan bo'lsa, oxirgi mavjud oyga tushamiz
    def _payroll_for(y, m):
        q = Salary.objects.filter(period_year=y, period_month=m)
        if branch_id:
            q = q.filter(branch_id=branch_id)
        return float(q.aggregate(s=Sum("final_amount"))["s"] or 0)
    payroll_amt = _payroll_for(cy, cm)
    payroll_inc = inc_c
    payroll_month = f"{_MONTHS_UZ[cm]} {str(cy)[2:]}"
    if payroll_amt == 0:
        payroll_amt = _payroll_for(py, pm)
        payroll_inc = inc_p
        payroll_month = f"{_MONTHS_UZ[pm]} {str(py)[2:]}"
    payroll = {"amount": round(payroll_amt), "ratio": round(payroll_amt / payroll_inc * 100, 1) if payroll_inc else 0, "month": payroll_month}

    # Sig'im va bo'sh joylar
    waitlist = Lead.objects.filter(status__in=[
        LeadStatus.NEW, LeadStatus.CONTACTED, LeadStatus.MEETING_SCHEDULED, LeadStatus.VISITED,
        LeadStatus.TRIAL_SCHEDULED, LeadStatus.TRIAL_ATTENDED, LeadStatus.CONTRACT_READY,
    ]).count()
    capacity = {
        "total": total_cap, "filled": in_groups, "free": max(0, total_cap - in_groups),
        "occupancy": metrics["avg_occupancy"], "waitlist": waitlist,
    }

    # ══════════════════ 2-daraja ══════════════════
    # Daromad kurs bo'yicha (joriy oy)
    revenue_by_course = sorted(
        [{"name": r["group__course__name"] or "Boshqa", "value": round(float(r["s"] or 0))}
         for r in cur_pay.exclude(group__isnull=True).values("group__course__name").annotate(s=Sum("amount")) if r["s"]],
        key=lambda x: x["value"], reverse=True,
    )

    # Kohort / retention — oxirgi 6 qabul oyi
    cohort = []
    for y, m, label in series[-6:]:
        enrolled = bf(Student.objects.filter(enrollment_date__year=y, enrollment_date__month=m)).count()
        act = bf(Student.objects.filter(enrollment_date__year=y, enrollment_date__month=m, status=StudentStatus.ACTIVE)).count()
        cohort.append({"month": label, "enrolled": enrolled, "active": act,
                       "retention": round(act / enrolled * 100) if enrolled else 0})

    # Davomat hafta kuni bo'yicha
    wd = {}
    for r in (bf(Attendance.objects.filter(lesson_date__gte=start))
              .annotate(d=ExtractIsoWeekDay("lesson_date")).values("d")
              .annotate(total=Count("id"), present=Count("id", filter=Q(status__in=present_st)))):
        wd[r["d"]] = (r["total"], r["present"])
    DAYS = ["Dush", "Sesh", "Chor", "Pay", "Jum", "Shan", "Yak"]
    attendance_by_weekday = []
    for i in range(1, 6):
        t, pr = wd.get(i, (0, 0))
        attendance_by_weekday.append({"day": DAYS[i - 1], "rate": round(pr / t * 100, 1) if t else 0})

    # Davomat status bo'yicha (joriy oy)
    att_status_labels = dict(AttendanceStatus.choices)
    attendance_by_status = [
        {"name": att_status_labels.get(r["status"], r["status"]), "value": r["c"]}
        for r in bf(Attendance.objects.filter(lesson_date__year=cy, lesson_date__month=cm))
        .values("status").annotate(c=Count("id"))
    ]

    # Taqqoslash uchun oldingi davr trendi (bir xil uzunlikda, indeks bo'yicha mos)
    trend_prev = []
    for (y, m) in prev_series:
        inc = inc_by_m.get((y, m), 0)
        exp = exp_by_m.get((y, m), 0)
        trend_prev.append({"income": round(inc), "profit": round(inc - exp)})

    # Prognoz ishonch oralig'i
    if recent_inc:
        avg_i = sum(recent_inc) / len(recent_inc)
        forecast["low"] = round(min(min(recent_inc), avg_i * 0.85))
        forecast["high"] = round(max(max(recent_inc), avg_i * 1.15))
    else:
        forecast["low"] = forecast["high"] = 0

    return {
        "months": len(series),
        "generated_at": today.isoformat(),
        "trend": trend,
        "trend_prev": trend_prev,
        "forecast": forecast,
        "enrollment": enrollment,
        "attendance_trend": attendance_trend[-6:],
        "income_by_method": income_by_method,
        "expense_by_category": expense_by_category,
        "collection": collection,
        "debt_aging": debt_aging,
        "payroll": payroll,
        "capacity": capacity,
        "revenue_by_course": revenue_by_course,
        "cohort": cohort,
        "attendance_by_weekday": attendance_by_weekday,
        "attendance_by_status": attendance_by_status,
        "status_dist": status_dist,
        "gender_dist": gender_dist,
        "age_dist": age_dist,
        "lead_funnel": lead_funnel,
        "top_groups": top_groups,
        "kpis": kpis,
        "sparklines": sparklines,
        "metrics": metrics,
        "insights": insights,
    }


def get_owner_dashboard() -> dict:
    """Umumiy owner dashboard — barcha filiallar bo'yicha."""
    from apps.students.models import Student, StudentStatus
    from apps.groups.models import Group, GroupStatus
    from apps.branches.models import Branch, BranchStatus
    from apps.payments.models import Payment, PaymentStatus, PaymentMethod
    from apps.expenses.models import Expense, ExpenseStatus
    from apps.attendance.models import Attendance, AttendanceStatus

    today = date.today()

    total_students = Student.objects.count()
    active_students = Student.objects.filter(status=StudentStatus.ACTIVE).count()
    active_groups = Group.objects.filter(status=GroupStatus.ACTIVE).count()
    active_branches = Branch.objects.filter(status=BranchStatus.ACTIVE).count()

    today_payments = Payment.objects.filter(payment_date=today, status=PaymentStatus.CONFIRMED)
    today_income = today_payments.aggregate(total=Sum("amount"))["total"] or Decimal("0")

    monthly_payments = Payment.objects.filter(
        payment_date__year=today.year, payment_date__month=today.month, status=PaymentStatus.CONFIRMED
    )
    monthly_income = monthly_payments.aggregate(total=Sum("amount"))["total"] or Decimal("0")

    income_by_method = {}
    for method, label in PaymentMethod.choices:
        amount = monthly_payments.filter(method=method).aggregate(t=Sum("amount"))["t"] or 0
        income_by_method[method] = {"label": label, "amount": float(amount)}

    monthly_expense = Expense.objects.filter(
        date__year=today.year, date__month=today.month, status=ExpenseStatus.PAID
    ).aggregate(total=Sum("amount"))["total"] or Decimal("0")

    monthly_net_profit = monthly_income - monthly_expense

    from apps.payments.services import calculate_student_debt
    from apps.students.models import Student as S
    debtors = S.objects.filter(status=StudentStatus.ACTIVE).select_related("parent", "group", "branch")
    total_debt = Decimal("0")
    debtor_count = 0
    for s in debtors[:500]:
        try:
            info = calculate_student_debt(s)
            if info["debt"] > 0:
                total_debt += Decimal(str(info["debt"]))
                debtor_count += 1
        except Exception:
            pass

    today_att = Attendance.objects.filter(lesson_date=today).aggregate(
        total=Count("id"),
        present=Count("id", filter=Q(status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE])),
    )
    att_total = today_att["total"] or 0
    att_present = today_att["present"] or 0
    att_rate = round(att_present / att_total * 100, 1) if att_total else 0

    return {
        "overview": {
            "students": {"active": active_students, "total": total_students},
            "groups": {"active": active_groups},
            "branches": {"active": active_branches},
        },
        "financial": {
            "today_income": float(today_income),
            "monthly_income": float(monthly_income),
            "monthly_expense": float(monthly_expense),
            "monthly_net_profit": float(monthly_net_profit),
            "income_by_method": income_by_method,
        },
        "debt": {
            "total_debt": float(total_debt),
            "debtor_count": debtor_count,
        },
        "attendance": {
            "today_rate": att_rate,
            "today_present": att_present,
            "today_total": att_total,
        },
    }


def get_branch_dashboard(branch_id: int) -> dict:
    """Filial admin dashboard — bir filial bo'yicha."""
    from apps.students.models import Student, StudentStatus
    from apps.groups.models import Group, GroupStatus
    from apps.payments.models import Payment, PaymentStatus, PaymentMethod
    from apps.expenses.models import Expense, ExpenseStatus
    from apps.attendance.models import Attendance, AttendanceStatus

    today = date.today()
    filters = {"branch_id": branch_id}

    active_students = Student.objects.filter(status=StudentStatus.ACTIVE, **filters).count()
    total_students = Student.objects.filter(**filters).count()
    active_groups = Group.objects.filter(status=GroupStatus.ACTIVE, **filters).count()

    monthly_payments = Payment.objects.filter(
        branch_id=branch_id, payment_date__year=today.year,
        payment_date__month=today.month, status=PaymentStatus.CONFIRMED
    )
    monthly_income = monthly_payments.aggregate(total=Sum("amount"))["total"] or Decimal("0")

    monthly_expense = Expense.objects.filter(
        branch_id=branch_id, date__year=today.year,
        date__month=today.month, status=ExpenseStatus.PAID
    ).aggregate(total=Sum("amount"))["total"] or Decimal("0")

    today_att = Attendance.objects.filter(branch_id=branch_id, lesson_date=today).aggregate(
        total=Count("id"),
        present=Count("id", filter=Q(status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE])),
    )
    att_total = today_att["total"] or 0
    att_present = today_att["present"] or 0
    att_rate = round(att_present / att_total * 100, 1) if att_total else 0

    return {
        "overview": {
            "students": {"active": active_students, "total": total_students},
            "groups": {"active": active_groups},
        },
        "financial": {
            "monthly_income": float(monthly_income),
            "monthly_expense": float(monthly_expense),
            "monthly_net_profit": float(monthly_income - monthly_expense),
        },
        "attendance": {
            "today_rate": att_rate,
            "today_present": att_present,
            "today_total": att_total,
        },
    }


def get_daily_report(branch_id: int, report_date: date) -> dict:
    """Kunlik hisobot."""
    from apps.payments.models import Payment, PaymentStatus, PaymentMethod
    from apps.expenses.models import Expense, ExpenseStatus
    from apps.students.models import Student, StudentStatus
    from apps.attendance.models import Attendance, AttendanceStatus

    payments = Payment.objects.filter(
        branch_id=branch_id,
        payment_date=report_date,
        status=PaymentStatus.CONFIRMED,
    )

    income = payments.aggregate(total=Sum("amount"))["total"] or Decimal("0")
    income_by_method = {
        method: float(
            payments.filter(method=method).aggregate(total=Sum("amount"))["total"] or 0
        )
        for method, _ in PaymentMethod.choices
    }

    expenses = Expense.objects.filter(
        branch_id=branch_id,
        date=report_date,
        status=ExpenseStatus.PAID,
    ).aggregate(total=Sum("amount"))["total"] or Decimal("0")

    attendance = Attendance.objects.filter(
        branch_id=branch_id,
        lesson_date=report_date,
    ).aggregate(
        total=Count("id"),
        present=Count("id", filter=Q(status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE])),
        absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
    )

    new_students = Student.objects.filter(
        branch_id=branch_id,
        enrollment_date=report_date,
    ).count()

    left_students = Student.objects.filter(
        branch_id=branch_id,
        left_date=report_date,
    ).count()

    return {
        "date": str(report_date),
        "income": float(income),
        "income_by_method": income_by_method,
        "expense": float(expenses),
        "profit": float(income - expenses),
        "attendance": attendance,
        "new_students": new_students,
        "left_students": left_students,
    }


def get_monthly_report(branch_id: int, year: int, month: int) -> dict:
    """Oylik hisobot."""
    from apps.payments.services import get_branch_cashbox
    from apps.students.models import Student, StudentStatus
    from apps.attendance.models import Attendance, AttendanceStatus

    cashbox = get_branch_cashbox(branch_id, year, month)

    students = Student.objects.filter(branch_id=branch_id)

    att_total = Attendance.objects.filter(
        branch_id=branch_id,
        lesson_date__year=year,
        lesson_date__month=month,
    ).aggregate(
        total=Count("id"),
        present=Count("id", filter=Q(status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE])),
    )

    att_rate = (
        round(att_total["present"] / att_total["total"] * 100, 1)
        if att_total["total"] else 0
    )

    return {
        "period": f"{month}/{year}",
        "financial": cashbox,
        "students": {
            "active": students.filter(status=StudentStatus.ACTIVE).count(),
            "total": students.count(),
        },
        "attendance_rate": att_rate,
    }


def generate_monthly_report_for_all_branches():
    """Barcha aktiv filiallar uchun oylik hisobot generatsiya."""
    from apps.branches.models import Branch, BranchStatus

    today = date.today()
    if today.month == 1:
        month, year = 12, today.year - 1
    else:
        month, year = today.month - 1, today.year

    branches = Branch.objects.filter(status=BranchStatus.ACTIVE)
    for branch in branches:
        try:
            report = get_monthly_report(branch.id, year, month)
            logger.info(f"Oylik hisobot: {branch.name} — {month}/{year}")
        except Exception as exc:
            logger.error(f"Hisobot xato: {branch.name} — {exc}")
