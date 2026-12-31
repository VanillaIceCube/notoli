from collections import Counter

from django.db import migrations, models
from django.db.models import F, Max, Prefetch


def migrate_tasks(apps, schema_editor):
    db = schema_editor.connection.alias
    tasks = apps.get_model("notes", "Task").objects.using(db)
    lists = apps.get_model("notes", "List").objects.using(db)
    links = apps.get_model("notes", "ListTask").objects.using(db)
    backups = apps.get_model("notes", "TaskPlacementBackup").objects.using(db)

    if links.exclude(list__board_id=F("task__board_id")).exists():
        raise RuntimeError("Resolve cross-board task placements before migrating.")
    recovery = {}
    positions = Counter()
    counts = Counter()
    # Load a stable batch before writing back to the same SQLite table.
    ordered = tasks.order_by("pk").prefetch_related(
        Prefetch("list_memberships", queryset=links.order_by("pk"))
    )
    remaining = ordered
    while batch := list(remaining[:500]):
        remaining = ordered.filter(pk__gt=batch[-1].pk)
        for task in batch:
            placements = [
                [link.pk, link.list_id, link.position]
                for link in task.list_memberships.all()
            ]
            counts[min(2, len(placements))] += 1
            if placements:
                # Link IDs preserve attachment order even when people reorder the lists.
                _, list_id, position = placements[0]
            else:
                if task.board_id not in recovery:
                    last = lists.filter(board_id=task.board_id).aggregate(
                        last=Max("position")
                    )["last"]
                    recovery[task.board_id] = lists.create(
                        board_id=task.board_id,
                        created_by_id=task.board.owner_id,
                        name="Recovered tasks",
                        position=0 if last is None else last + 1,
                    ).pk
                list_id = recovery[task.board_id]
                position = positions[list_id]
                positions[list_id] += 1
            backups.create(
                task_id=task.pk,
                placements=placements,
                recovery_list_id=None if placements else list_id,
            )
            tasks.filter(pk=task.pk).update(list_id=list_id, position=position)

    # Preserve the old (position, membership ID) order if positions were tied.
    original = links.filter(task__list_id=F("list_id")).order_by(
        "list_id", "position", "pk"
    )
    next_position = Counter()
    for list_id, task_id, position in original.values_list(
        "list_id", "task_id", "position"
    ):
        adjusted = max(next_position[list_id], position)
        next_position[list_id] = adjusted + 1
        if adjusted != position:
            tasks.filter(pk=task_id).update(position=adjusted)
    print(
        f"Task placements before migration: {counts[0]} unlisted, {counts[1]} single, {counts[2]} multiple."
    )


def restore_tasks(apps, schema_editor):
    db = schema_editor.connection.alias
    tasks = apps.get_model("notes", "Task").objects.using(db)
    lists = apps.get_model("notes", "List").objects.using(db)
    links = apps.get_model("notes", "ListTask").objects.using(db)
    backups = apps.get_model("notes", "TaskPlacementBackup").objects.using(db)
    boards = dict(lists.values_list("pk", "board_id"))
    recovered = set()
    tasks.update(
        board_id=models.Subquery(
            lists.filter(pk=models.OuterRef("list_id")).values("board_id")[:1]
        )
    )
    for backup in backups.select_related("task").iterator():
        if backup.recovery_list_id:
            recovered.add(backup.recovery_list_id)
        for pk, list_id, position in backup.placements:
            if boards.get(list_id) != boards[backup.task.list_id]:
                raise RuntimeError(
                    "Original list missing or moved. Restore the pre-migration backup."
                )
            links.create(
                pk=pk, task_id=backup.task_id, list_id=list_id, position=position
            )
    # New tasks retain their current list on rollback.
    for task in tasks.exclude(pk__in=backups.values("task_id")).iterator():
        links.create(task_id=task.pk, list_id=task.list_id, position=task.position)
        recovered.discard(task.list_id)
    tasks.filter(list_id__in=recovered).update(list_id=None)
    lists.filter(pk__in=recovered).delete()


class Migration(migrations.Migration):
    dependencies = [("notes", "0021_task_priority_levels")]
    operations = [
        migrations.AddField(
            "task",
            "list",
            models.ForeignKey(
                "notes.list", null=True, related_name="+", on_delete=models.CASCADE
            ),
        ),
        migrations.AddField("task", "position", models.PositiveIntegerField(default=0)),
        migrations.CreateModel(
            name="TaskPlacementBackup",
            fields=[
                (
                    "task",
                    models.OneToOneField(
                        "notes.task",
                        primary_key=True,
                        serialize=False,
                        related_name="+",
                        on_delete=models.CASCADE,
                    ),
                ),
                ("placements", models.JSONField()),
                ("recovery_list_id", models.BigIntegerField(null=True)),
            ],
        ),
        migrations.AlterField(
            "task",
            "board",
            models.ForeignKey(
                "notes.board", null=True, related_name="tasks", on_delete=models.CASCADE
            ),
        ),
        migrations.RunPython(migrate_tasks, restore_tasks),
        migrations.RemoveField("list", "tasks"),
        migrations.DeleteModel("ListTask"),
        migrations.RemoveField("task", "board"),
        migrations.AlterField(
            "task",
            "list",
            models.ForeignKey(
                "notes.list", related_name="tasks", on_delete=models.CASCADE
            ),
        ),
        migrations.AlterModelOptions(
            "task",
            options={
                "verbose_name": "Task",
                "verbose_name_plural": "Tasks",
                "ordering": ["position", "id"],
            },
        ),
    ]
