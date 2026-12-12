from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import models, router, transaction
from django.db.models import Max, Q
from django.utils import timezone


class BoardQuerySet(models.QuerySet):
    def accessible_to(self, user):
        return self.filter(
            Q(owner=user) | Q(created_by=user) | Q(collaborators=user)
        ).distinct()


# Board: A container for lists and tasks.
class Board(models.Model):
    hidden_by = models.ManyToManyField(
        settings.AUTH_USER_MODEL, related_name="+", blank=True
    )
    # Attributes
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    # Ownership
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="owned_boards",
    )
    collaborators = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True, related_name="collaborating_boards"
    )

    # Metadata
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="created_boards",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = BoardQuerySet.as_manager()

    def eligible_assignees(self, collaborator_ids=None):
        members = (
            Q(collaborating_boards=self)
            if collaborator_ids is None
            else Q(pk__in=collaborator_ids)
        )
        return (
            get_user_model()
            .objects.filter(
                Q(pk=self.owner_id) | Q(pk=self.created_by_id) | members,
                is_active=True,
            )
            .distinct()
        )

    def clear_ineligible_assignments(
        self, member_ids=None, *, actor=None, collaborator_ids=None
    ):
        assigned = self.tasks.filter(assignee__isnull=False)
        if member_ids is not None:
            assigned = assigned.filter(assignee_id__in=member_ids)
        assigned.exclude(
            assignee__in=self.eligible_assignees(collaborator_ids)
        ).unassign(actor=actor)

    def save(self, *args, **kwargs):
        if self.owner_id is None and self.created_by_id is not None:
            self.owner = self.created_by
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name = "Board"
        verbose_name_plural = "Boards"


# List: A singular List within the Board
class List(models.Model):
    hidden_by = models.ManyToManyField(
        settings.AUTH_USER_MODEL, related_name="+", blank=True
    )
    # Attributes
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    # Scope
    board = models.ForeignKey(Board, on_delete=models.CASCADE, related_name="lists")
    tasks = models.ManyToManyField(
        "Task",
        blank=True,
        related_name="lists",
        through="ListTask",
    )
    position = models.PositiveIntegerField(default=0)

    # Metadata
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="created_lists",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name = "List"
        verbose_name_plural = "Lists"
        ordering = ["position", "created_at", "id"]


class TaskPriority(models.TextChoices):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"


class TaskQuerySet(models.QuerySet):
    def unassign(self, *, actor=None):
        from .activity import record_unassignments

        with transaction.atomic(using=self.db):
            assigned = list(
                self.filter(assignee__isnull=False)
                .select_for_update()
                .select_related("assignee")
                .order_by("pk")
            )
            record_unassignments(assigned, actor, self.db)
            return (
                self.model.objects.using(self.db)
                .filter(pk__in=[task.pk for task in assigned])
                .update(assignee=None, updated_by=actor, updated_at=timezone.now())
            )


# A task can belong to multiple lists on its board.
class Task(models.Model):
    STATUS_NOT_STARTED = "Not Started"
    STATUS_IN_PROGRESS = "In Progress"
    STATUS_BLOCKED = "Blocked"
    STATUS_COMPLETE = "Complete"
    STATUS_CANCELLED = "Cancelled"
    CLOSED_STATUSES = (STATUS_COMPLETE, STATUS_CANCELLED)
    STATUS_CHOICES = [
        (STATUS_NOT_STARTED, "Not Started"),
        (STATUS_IN_PROGRESS, "In Progress"),
        (STATUS_BLOCKED, "Blocked"),
        (STATUS_COMPLETE, "Done"),
        (STATUS_CANCELLED, "Cancelled"),
    ]

    # Attributes
    text = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    due_date = models.DateField(blank=True, null=True)
    priority = models.CharField(
        max_length=6, choices=TaskPriority.choices, blank=True, null=True
    )
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="assigned_tasks",
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default=STATUS_NOT_STARTED,
    )

    # Scope
    board = models.ForeignKey(Board, on_delete=models.CASCADE, related_name="tasks")
    completed_at = models.DateTimeField(null=True, editable=False)
    completed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        editable=False,
        on_delete=models.SET_NULL,
        related_name="completed_tasks",
    )

    # Metadata
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="created_tasks"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        editable=False,
        on_delete=models.SET_NULL,
        related_name="updated_tasks",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TaskQuerySet.as_manager()

    def clean(self):
        if self.assignee_id and self.board_id:
            if not self.board.eligible_assignees().filter(pk=self.assignee_id).exists():
                raise ValidationError({"assignee": "Choose a member of this board."})

    def save(self, *args, actor=None, source="member", **kwargs):
        from .activity import record_task_save

        fields = kwargs.get("update_fields")
        if fields is not None and not fields:
            return super().save(*args, **kwargs)
        self.updated_by = actor
        if fields is not None:
            fields = kwargs["update_fields"] = {*fields, "updated_by", "updated_at"}
        if fields is None or "status" in fields:
            if self.status not in self.CLOSED_STATUSES:
                self.completed_at = None
                self.completed_by = None
            elif self.completed_at is None:
                self.completed_at = timezone.now()
                self.completed_by = actor
            if fields is not None:
                fields.update(("completed_at", "completed_by"))
        database = kwargs.get("using") or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=database):
            previous = None
            if self.pk is not None:
                previous = (
                    Task.objects.using(database)
                    .select_for_update()
                    .filter(pk=self.pk)
                    .first()
                )
            result = super().save(*args, **kwargs)
            record_task_save(self, previous, fields, actor, source, database)
            return result

    def __str__(self):
        return self.text

    class Meta:
        verbose_name = "Task"
        verbose_name_plural = "Tasks"


class TaskActivity(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="activity")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+"
    )
    actor_name = models.TextField()
    source = models.CharField(max_length=10)
    kind = models.CharField(max_length=10)
    body = models.TextField(blank=True)
    changes = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["task", "id"], name="task_activity_cursor")]


class ListTask(models.Model):
    list = models.ForeignKey(
        List, on_delete=models.CASCADE, related_name="task_memberships"
    )
    task = models.ForeignKey(
        Task, on_delete=models.CASCADE, related_name="list_memberships"
    )
    position = models.PositiveIntegerField(default=0)

    def save(self, *args, **kwargs):
        if self._state.adding and self.position == 0:
            max_position = (
                ListTask.objects.filter(list=self.list)
                .exclude(task=self.task)
                .aggregate(Max("position"))["position__max"]
            )
            if max_position is not None:
                self.position = max_position + 1
        super().save(*args, **kwargs)

    class Meta:
        db_table = "notes_list_tasks"
        verbose_name = "List Task"
        verbose_name_plural = "List Tasks"
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["list", "task"], name="unique_list_task_membership"
            )
        ]
