from django.conf import settings
from django.db import models


class Settings(models.Model):
    class AutoHideTiming(models.TextChoices):
        OFF = "off", "Off"
        IMMEDIATE = "immediate", "Immediately"
        FIVE_MINUTES = "5m", "5 min"
        ONE_DAY = "24h", "24 hr"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, primary_key=True
    )
    auto_hide_timing = models.CharField(
        max_length=9, choices=AutoHideTiming.choices, default=AutoHideTiming.OFF
    )
    descriptive_task_modal = models.BooleanField(default=False)
