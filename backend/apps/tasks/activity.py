"""Append-only task discussion and history, shared by REST and MCP writes."""

from datetime import date

from apps.notifications.services import display_name

from .models import TaskActivity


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


def field_value(task, field):
    if field == "assignee":
        return member_value(task.assignee)
    value = getattr(task, field)
    return value.isoformat() if isinstance(value, date) else value


def record_task_save(task, previous, saved_fields, actor, source, database):
    if previous is None:
        entry(task.pk, actor, "created", source=source).save(using=database)
        return
    changes = {}
    for field in ("text", "description", "status", "priority", "due_date", "assignee"):
        attribute = "assignee_id" if field == "assignee" else field
        if saved_fields is not None and not {field, attribute}.intersection(
            saved_fields
        ):
            continue
        if getattr(previous, attribute) == getattr(task, attribute):
            continue
        before, after = field_value(previous, field), field_value(task, field)
        if before != after:
            changes[field] = {"from": before, "to": after}
    if changes:
        entry(task.pk, actor, "change", source=source, changes=changes).save(
            using=database
        )


def record_unassignments(tasks, actor, database):
    TaskActivity.objects.using(database).bulk_create(
        [
            entry(
                task.pk,
                actor,
                "change",
                source="system",
                changes={"assignee": {"from": member_value(task.assignee), "to": None}},
            )
            for task in tasks
        ]
    )


def record_list_changes(board_list, before, after, actor, source):
    membership = {"id": board_list.pk, "name": board_list.name}
    TaskActivity.objects.bulk_create(
        [
            entry(
                task_id,
                actor,
                "change",
                source=source,
                changes={
                    "list": {
                        "from": membership if task_id in before else None,
                        "to": membership if task_id in after else None,
                    }
                },
            )
            for task_id in sorted(before ^ after)
        ]
    )
