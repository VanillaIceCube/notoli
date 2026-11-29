from rest_framework import serializers

from .models import Settings


class SettingsSerializer(serializers.Serializer):
    auto_hide_timing = serializers.ChoiceField(choices=Settings.AutoHideTiming.choices)
