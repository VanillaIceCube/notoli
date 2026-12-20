from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.notifications.services import display_name

from . import services
from .activity import TaskActivity
from .models import Board, List, Task

User = get_user_model()


class UserDisplayNameField(serializers.ReadOnlyField):
    def to_representation(self, user):
        return display_name(user)


class UserSummarySerializer(serializers.ModelSerializer):
    display_name = UserDisplayNameField(source="*")

    class Meta:
        model = User
        fields = ("id", "username", "email", "display_name")


class BoardSerializer(serializers.ModelSerializer):
    revision = serializers.SerializerMethodField()
    get_revision = staticmethod(services.removal_revision)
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
    revision = serializers.SerializerMethodField()
    get_revision = staticmethod(services.removal_revision)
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


class TaskActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskActivity
        fields = (
            "id",
            "kind",
            "actor",
            "actor_name",
            "source",
            "created_at",
            "changes",
            "body",
        )
        read_only_fields = fields


COMMENT_MAX_LENGTH = 2000


class CommentSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=COMMENT_MAX_LENGTH)


class ActivityPageSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(
        choices=("all", "comments", "history", "status"), default="all"
    )
    before = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    after = serializers.IntegerField(min_value=0, max_value=2**63 - 1, required=False)

    def validate(self, attrs):
        if "before" in attrs and "after" in attrs:
            raise serializers.ValidationError("Choose one activity cursor.")
        return attrs


class TaskSerializer(serializers.ModelSerializer):
    assignee = serializers.IntegerField(
        source="assignee_id",
        min_value=1,
        max_value=2**63 - 1,
        required=False,
        allow_null=True,
    )
    assignee_name = UserDisplayNameField(source="assignee")
    created_by_name = UserDisplayNameField(source="created_by")
    updated_by_name = UserDisplayNameField(source="updated_by")
    completed_by_name = UserDisplayNameField(source="completed_by")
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
        extra_kwargs = {"board": {"required": False}}

    def validate(self, attrs):
        request = self.context.get("request")
        actor = self.context.get("actor") or getattr(request, "user", None)
        services.validate_task_data(actor, attrs, self.instance)
        return attrs
