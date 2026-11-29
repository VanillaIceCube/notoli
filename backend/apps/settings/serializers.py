from rest_framework import serializers

from .models import Settings


class SettingsSerializer(serializers.Serializer):
    auto_hide_timing = serializers.ChoiceField(choices=Settings.AutoHideTiming.choices)

    def to_internal_value(self, data):
        if isinstance(data, dict):
            unknown = data.keys() - self.fields.keys()
            if unknown:
                raise serializers.ValidationError(
                    {key: "Unknown setting." for key in sorted(unknown)}
                )
        return super().to_internal_value(data)
