"""Append-only task discussion and history, shared by REST and MCP writes."""

from django.conf import settings
from django.db import models

from apps.notifications.services import display_name


class TaskActivity(models.Model):
    task = models.ForeignKey("Task", on_delete=models.CASCADE, related_name="activity")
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


def entry(task_id, actor, kind, *, source="member", **values):
    return TaskActivity(
        task_id=task_id,
        actor=actor,
        actor_name=display_name(actor) if actor else "Notoli",
        source=source if actor else "system",
        kind=kind,
        **values,
    )


def member_value(user):
    return {"id": user.pk, "name": display_name(user)} if user else None


def record_task_save(task, previous, update_fields, actor, source):
    database = task._state.db
    if previous is None:
        entry(task.pk, actor, "created", source=source).save(using=database)
        return

    changes = {}
    for field in ("text", "description", "status", "priority", "due_date"):
        if update_fields is not None and field not in update_fields:
            continue
        before, after = getattr(previous, field), getattr(task, field)
        if field == "due_date":
            before = str(before) if before else None
            after = str(after) if after else None
        if before != after:
            changes[field] = {"from": before, "to": after}

    saved_assignee = (
        update_fields is None
        or "assignee" in update_fields
        or "assignee_id" in update_fields
    )
    if saved_assignee and previous.assignee_id != task.assignee_id:
        changes["assignee"] = {
            "from": member_value(previous.assignee),
            "to": member_value(task.assignee),
        }

    if changes:
        entry(task.pk, actor, "change", source=source, changes=changes).save(
            using=database
        )


def record_unassignments(tasks, actor, database):
    events = []
    for task in tasks:
        change = {"from": member_value(task.assignee), "to": None}
        events.append(
            entry(
                task.pk, actor, "change", source="system", changes={"assignee": change}
            )
        )
    TaskActivity.objects.using(database).bulk_create(events)


def record_list_changes(board_list, before, after, actor, source):
    membership = {"id": board_list.pk, "name": board_list.name}
    events = []
    for task_id in sorted(before.symmetric_difference(after)):
        change = {
            "from": membership if task_id in before else None,
            "to": membership if task_id in after else None,
        }
        events.append(
            entry(task_id, actor, "change", source=source, changes={"list": change})
        )
    TaskActivity.objects.bulk_create(events)
