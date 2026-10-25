"""
§17 Xonalar va rejalashtirish.

Xona — filialning boshqariladigan resursi. Guruh jadvali (GroupSchedule)
xonaga bog'lanadi va konflikt tekshiruvi shu asosda amalga oshadi.
"""

from django.db import models


class Room(models.Model):
    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.CASCADE, related_name="rooms",
        verbose_name="Filial", db_index=True,
    )
    name = models.CharField(max_length=100, verbose_name="Xona nomi")
    capacity = models.PositiveIntegerField(default=0, verbose_name="Sig'im")
    floor = models.CharField(max_length=20, blank=True, verbose_name="Qavat")
    is_active = models.BooleanField(default=True, db_index=True)
    note = models.CharField(max_length=200, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Xona"
        verbose_name_plural = "Xonalar"
        ordering = ["branch", "name"]
        constraints = [
            models.UniqueConstraint(fields=["branch", "name"], name="uniq_room_branch_name"),
        ]

    def __str__(self):
        return f"{self.name} ({self.branch.name})"
