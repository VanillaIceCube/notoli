from django.conf import settings
from django.db import models


class Settings(models.Model):
    class AutoHideTiming(models.TextChoices):
        OFF = "off", "Off"
        IMMEDIATE = "immediate", "Immediately"
        FIVE_MINUTES = "5m", "5 min"
        ONE_DAY = "24h", "24 hr"

    class ActivityFilter(models.TextChoices):
        COMMENTS = "comments", "Comments"
        ALL = "all", "All activity"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, primary_key=True
    )
    auto_hide_timing = models.CharField(
        max_length=9, choices=AutoHideTiming.choices, default=AutoHideTiming.OFF
    )
    descriptive_task_modal = models.BooleanField(default=False)
    activity_default_filter = models.CharField(
        max_length=8, choices=ActivityFilter.choices, default=ActivityFilter.ALL
    )
    compact_actions = models.BooleanField(default=True)
    group_field_changes = models.BooleanField(default=True)
