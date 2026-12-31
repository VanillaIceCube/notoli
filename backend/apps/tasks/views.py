"""HTTP serialization around the shared board, list, and task domain operations."""

from collections.abc import Mapping

from django.db.models import OuterRef, Subquery, prefetch_related_objects
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import SAFE_METHODS, IsAuthenticated
from rest_framework.response import Response

from . import services
from .serializers import (
    ActivityPageSerializer,
    BoardDetailSerializer,
    BoardSerializer,
    CommentSerializer,
    ListSerializer,
    TaskActivitySerializer,
    TaskSerializer,
)


class RejectRetiredTaskFields:
    """Reject retired task fields before REST writes can change records."""

    retired_fields = ("note", "notes", "note_text")

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in SAFE_METHODS or not isinstance(request.data, Mapping):
            return

        errors = {
            field: ["This field has been removed."]
            for field in self.retired_fields
            if field in request.data
        }
        if errors:
            raise ValidationError(errors)


class BoardViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = BoardSerializer

    def get_serializer_class(self):
        return BoardDetailSerializer if self.action == "retrieve" else BoardSerializer

    def get_queryset(self):
        if self.action == "list":
            return (
                services.visible_boards(self.request.user)
                .select_related("owner")
                .prefetch_related(*services.board_impact())
            )
        return services.boards_for(self.request.user)

    def perform_create(self, serializer):
        serializer.instance = services.create_board(
            self.request.user, serializer.validated_data
        )

    def perform_update(self, serializer):
        serializer.instance = services.update_board(
            self.request.user,
            serializer.validated_data,
            serializer.instance,
            expected_updated_at=self.request.data.get("expected_updated_at"),
            expected_revision=self.request.data.get("expected_revision"),
        )

    def perform_destroy(self, instance):
        revisions = self.request.query_params.getlist("expected_revision")
        services.delete_board(
            self.request.user,
            instance,
            expected_revision=revisions[0] if len(revisions) == 1 else None,
        )

    @action(detail=True, methods=["post"], url_path="collaborators")
    def add_collaborator(self, request, pk=None):
        board = services.add_collaborator(
            request.user, self.get_object().pk, request.data.get("identifier")
        )
        return Response(self.get_serializer(board).data)

    @action(
        detail=True, methods=["delete"], url_path="collaborators/(?P<user_id>[^/.]+)"
    )
    def remove_collaborator(self, request, pk=None, user_id=None):
        board = services.remove_collaborator(
            request.user, self.get_object().pk, user_id
        )
        return Response(self.get_serializer(board).data)


class ListViewSet(RejectRetiredTaskFields, viewsets.ModelViewSet):
    retired_fields = (*RejectRetiredTaskFields.retired_fields, "tasks", "board_id")
    permission_classes = [IsAuthenticated]
    serializer_class = ListSerializer

    def get_queryset(self):
        if self.action == "list":
            return services.visible_lists(
                self.request.user, board_id=self.request.query_params.get("board")
            ).prefetch_related("tasks")
        return services.lists_for(
            self.request.user, board_id=self.request.query_params.get("board")
        )

    def perform_create(self, serializer):
        serializer.instance = services.create_list(
            self.request.user, serializer.validated_data
        )

    def perform_update(self, serializer):
        serializer.instance = services.update_list(
            self.request.user,
            serializer.validated_data,
            serializer.instance,
            expected_updated_at=self.request.data.get("expected_updated_at"),
        )

    def perform_destroy(self, instance):
        revisions = self.request.query_params.getlist("expected_revision")
        services.delete_list(
            self.request.user,
            instance,
            expected_revision=revisions[0] if len(revisions) == 1 else None,
        )

    @action(detail=False, methods=["patch"], url_path="reorder")
    def reorder(self, request):
        rows = services.reorder_lists(
            request.user,
            request.data.get("board"),
            request.data.get("ordered_ids"),
            visible_only=True,
        )
        prefetch_related_objects(rows, "tasks")
        return Response(self.get_serializer(rows, many=True).data)


class TaskViewSet(RejectRetiredTaskFields, viewsets.ModelViewSet):
    retired_fields = (
        *RejectRetiredTaskFields.retired_fields,
        "due_time",
        "board",
        "board_id",
        "list_id",
        "lists",
    )
    permission_classes = [IsAuthenticated]
    serializer_class = TaskSerializer

    def get_queryset(self):
        tasks = services.tasks_for(
            self.request.user,
            board_id=self.request.query_params.get("board"),
            list_id=self.request.query_params.get("list"),
        )
        if self.action == "list":
            return services.filter_task_listing(
                tasks, self.request.user, self.request.query_params
            )
        return tasks

    def perform_create(self, serializer):
        serializer.instance = services.create_task(
            self.request.user, serializer.validated_data
        )

    def perform_update(self, serializer):
        serializer.instance = services.update_task(
            self.request.user,
            serializer.validated_data,
            serializer.instance,
            expected_updated_at=self.request.data.get("expected_updated_at"),
        )

    def perform_destroy(self, instance):
        revisions = self.request.query_params.getlist("expected_updated_at")
        services.delete_task(
            self.request.user,
            instance,
            expected_updated_at=revisions[0] if len(revisions) == 1 else None,
        )

    @action(detail=True, methods=["get"])
    def activity(self, request, pk=None):
        task = self.get_object()
        query = ActivityPageSerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data
        events = services.task_activity(task, params["kind"])
        if params["kind"] == "history":
            # The timeline needs comment boundaries even across filtered pages.
            previous = task.activity.filter(pk__lt=OuterRef("pk")).order_by("-pk")
            events = events.annotate(previous_id=Subquery(previous.values("pk")[:1]))
        forward = "after" in params
        if forward:
            events = events.filter(pk__gt=params["after"])
        elif "before" in params:
            events = events.filter(pk__lt=params["before"])

        page_size = 30
        rows = list(events.order_by("pk" if forward else "-pk")[: page_size + 1])
        page = rows[:page_size]
        if not forward:
            page.reverse()
        return Response(
            {
                "results": TaskActivitySerializer(page, many=True).data,
                "has_more": len(rows) > page_size,
            }
        )

    @action(detail=True, methods=["post"])
    def comments(self, request, pk=None):
        task = self.get_object()
        data = CommentSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        comment = services.add_task_comment(
            request.user, task, data.validated_data["body"]
        )
        return Response(TaskActivitySerializer(comment).data, status=201)

    @action(detail=False, methods=["patch"], url_path="reorder")
    def reorder(self, request):
        rows = services.reorder_tasks(
            request.user, request.data.get("list"), request.data.get("ordered_ids")
        )
        return Response(self.get_serializer(rows, many=True).data)
