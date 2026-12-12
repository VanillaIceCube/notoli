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
        assigned = self.tasks.all()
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


class TaskStatus(models.TextChoices):
    NOT_STARTED = "Not Started"
    IN_PROGRESS = "In Progress"
    BLOCKED = "Blocked"
    COMPLETE = "Complete", "Done"
    CANCELLED = "Cancelled"


class TaskQuerySet(models.QuerySet):
    def unassign(self, *, actor=None):
        from .activity import record_unassignments

        with transaction.atomic(using=self.db):
            assigned = (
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
    CLOSED_STATUSES = (TaskStatus.COMPLETE, TaskStatus.CANCELLED)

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
        choices=TaskStatus.choices,
        default=TaskStatus.NOT_STARTED,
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

    def save(
        self, *, actor=None, source="member", using=None, update_fields=None, **kwargs
    ):
        from .activity import record_task_save

        if update_fields is not None:
            if not update_fields:
                return
            update_fields = {*update_fields, "updated_by", "updated_at"}
        self.updated_by = actor
        if update_fields is None or "status" in update_fields:
            if self.status not in self.CLOSED_STATUSES:
                self.completed_at = None
                self.completed_by = None
            elif self.completed_at is None:
                self.completed_at = timezone.now()
                self.completed_by = actor
            if update_fields is not None:
                update_fields.update(("completed_at", "completed_by"))

        using = using or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=using):
            previous = None
            if self.pk is not None:
                previous = (
                    Task.objects.using(using)
                    .select_for_update()
                    .filter(pk=self.pk)
                    .first()
                )
            super().save(using=using, update_fields=update_fields, **kwargs)
            record_task_save(self, previous, update_fields, actor, source)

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
