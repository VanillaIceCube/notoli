from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.notifications.services import display_name

from . import services
from .models import Board, List, Task

User = get_user_model()


class UserSummarySerializer(serializers.ModelSerializer):
    display_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("id", "username", "email", "display_name")

    def get_display_name(self, obj):
        return display_name(obj)


class BoardSerializer(serializers.ModelSerializer):
    owner_details = UserSummarySerializer(source="owner", read_only=True)
    collaborators_details = UserSummarySerializer(
        source="collaborators", many=True, read_only=True
    )

    class Meta:
        model = Board
        exclude = ("hidden_by",)
        # Domain creation supplies the authenticated owner and creator.
        extra_kwargs = {"owner": {"required": False}, "created_by": {"required": False}}


class BoardDetailSerializer(BoardSerializer):
    eligible_assignees = serializers.SerializerMethodField()

    def get_eligible_assignees(self, board):
        return [
            {"id": user.pk, "display_name": display_name(user)}
            for user in board.eligible_assignees().order_by("username", "pk")
        ]


class ListSerializer(serializers.ModelSerializer):
    tasks = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Task.objects.all(),
        required=False,
    )

    class Meta:
        model = List
        exclude = ("hidden_by",)
        # Domain creation supplies the authenticated owner and creator.
        extra_kwargs = {
            "created_by": {"required": False},
        }

    def validate(self, attrs):
        services.validate_list_data(attrs, self.instance)
        return attrs


class TaskListSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = List
        fields = ("id", "name")


class TaskSerializer(serializers.ModelSerializer):
    assignee = serializers.IntegerField(
        source="assignee_id",
        min_value=1,
        max_value=2**63 - 1,
        required=False,
        allow_null=True,
    )
    assignee_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    updated_by_name = serializers.SerializerMethodField()
    completed_by_name = serializers.SerializerMethodField()
    lists = TaskListSummarySerializer(many=True, read_only=True)
    list = serializers.PrimaryKeyRelatedField(
        queryset=List.objects.all(),
        write_only=True,
        required=False,
    )

    class Meta:
        model = Task
        fields = "__all__"
        read_only_fields = ("created_by",)
        extra_kwargs = {
            "board": {"required": False},
            "priority": {"allow_blank": False},
        }

    def get_assignee_name(self, obj):
        return display_name(obj.assignee) if obj.assignee_id else None

    def get_created_by_name(self, obj):
        return display_name(obj.created_by)

    def get_updated_by_name(self, obj):
        return display_name(obj.updated_by) if obj.updated_by_id else None

    def get_completed_by_name(self, obj):
        return display_name(obj.completed_by) if obj.completed_by_id else None

    def validate(self, attrs):
        request = self.context.get("request")
        actor = self.context.get("actor") or getattr(request, "user", None)
        services.validate_task_data(actor, attrs, self.instance)
        return attrs
