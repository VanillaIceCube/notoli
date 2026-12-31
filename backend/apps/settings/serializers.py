from rest_framework import serializers

from .models import Settings


class VisibilitySerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["board", "list"])
    item_id = serializers.IntegerField(min_value=1)
    visible = serializers.BooleanField(required=True)


class SettingsSerializer(serializers.Serializer):
    auto_hide_timing = serializers.ChoiceField(choices=Settings.AutoHideTiming.choices)
    descriptive_task_modal = serializers.BooleanField()
    activity_default_filter = serializers.ChoiceField(
        choices=Settings.ActivityFilter.choices
    )
    compact_actions = serializers.BooleanField()
    group_field_changes = serializers.BooleanField()

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Provide at least one setting.")
        return attrs

    def to_internal_value(self, data):
        if isinstance(data, dict):
            unknown = data.keys() - self.fields.keys()
            if unknown:
                raise serializers.ValidationError(
                    {key: "Unknown setting." for key in sorted(unknown)}
                )
        return super().to_internal_value(data)
