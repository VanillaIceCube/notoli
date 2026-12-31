"""Rehearse the ownership change and its reverse against the actual schema."""

from datetime import date

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.db.models import F
from django.test import TransactionTestCase
from django.utils import timezone


class SingleListMigrationTests(TransactionTestCase):
    def migrate(self, name):
        executor = MigrationExecutor(connection)
        targets = [("notes", name)] if name else executor.loader.graph.leaf_nodes()
        executor.migrate(targets)
        return executor.loader.project_state(targets).apps

    def test_upgrade_and_restore(self):
        self.addCleanup(self.migrate, None)
        old = self.migrate("0021_task_priority_levels")
        owner = old.get_model("authentication", "User").objects.create(
            username="owner", email="owner@example.test"
        )
        boards = [
            old.get_model("notes", "Board").objects.create(
                owner=owner, created_by=owner, name=name
            )
            for name in ("Work", "Home")
        ]
        first, second = [
            old.get_model("notes", "List").objects.create(
                board=boards[0], created_by=owner, name=name, position=i
            )
            for i, name in enumerate(("Recovered tasks", "Doing"))
        ]
        tasks = old.get_model("notes", "Task").objects
        links = old.get_model("notes", "ListTask").objects
        events = old.get_model("notes", "TaskActivity").objects
        single, multi, unlisted, another, private = [
            tasks.create(
                board=board,
                created_by=owner,
                text=str(i),
                assignee=owner,
                description="Details",
                due_date=date(2027, 1, 1),
                status="Complete",
                completed_by=owner,
                completed_at=timezone.now(),
            )
            for i, board in enumerate([boards[0]] * 4 + [boards[1]])
        ]
        links.create(task=multi, list=second, position=4)
        links.create(task=multi, list=first, position=1)
        links.create(task=single, list=second, position=4)
        for kind in ("comment", "history"):
            events.create(
                task=multi,
                actor=owner,
                actor_name="Owner",
                kind=kind,
                source="member",
                body="Keep",
            )
        event_data = list(events.order_by("pk").values())
        original = list(links.order_by("pk").values())
        details = list(tasks.order_by("pk").values())
        current = self.migrate("0022_single_list_tasks")
        migrated = current.get_model("notes", "Task").objects
        self.assertEqual(
            list(migrated.filter(list=second.pk).values_list("pk", flat=True)),
            [multi.pk, single.pk],
        )
        self.assertEqual(
            list(
                current.get_model("notes", "TaskActivity")
                .objects.order_by("pk")
                .values()
            ),
            event_data,
        )
        self.assertEqual(migrated.count(), len(details))
        fields = [key for key in details[0] if key != "board_id"]
        after = migrated.order_by("pk").values(*fields, board_id=F("list__board_id"))
        self.assertEqual(list(after), details)
        recovery = migrated.get(pk=unlisted.pk).list
        self.assertEqual(recovery.name, "Recovered tasks")
        self.assertEqual(recovery.position, 2)
        self.assertEqual(
            list(recovery.tasks.values_list("pk", flat=True)), [unlisted.pk, another.pk]
        )
        self.assertNotEqual(migrated.get(pk=private.pk).list_id, recovery.pk)
        new = migrated.create(
            list_id=second.pk, created_by_id=owner.pk, text="New", position=6
        )
        restored = self.migrate("0021_task_priority_levels")
        restored_links = restored.get_model("notes", "ListTask").objects
        self.assertEqual(
            list(restored_links.exclude(task_id=new.pk).order_by("pk").values()),
            original,
        )
        self.assertEqual(restored_links.get(task_id=new.pk).list_id, second.pk)
        self.assertEqual(
            list(
                restored.get_model("notes", "Task")
                .objects.exclude(pk=new.pk)
                .order_by("pk")
                .values()
            ),
            details,
        )
        self.assertEqual(restored.get_model("notes", "List").objects.count(), 2)
