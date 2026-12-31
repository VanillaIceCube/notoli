"""Board list order and per-list task order persist independently."""

from django.db import DatabaseError, connection
from django.test.utils import CaptureQueriesContext
from rest_framework import status
from rest_framework.test import APITestCase

from .. import services
from ..models import Board, List, ListTask, Task
from .helpers import ListApiFixtures, TaskApiFixtures


class ReorderBatchTests(TaskApiFixtures, APITestCase):
    def create_rows(self, count):
        board = Board.objects.create(name="Ordering", created_by=self.owner)
        lists = List.objects.bulk_create(
            List(board=board, created_by=self.owner, name=str(i), position=i)
            for i in range(count)
        )
        tasks = Task.objects.bulk_create(
            Task(board=board, created_by=self.owner, text=str(i)) for i in range(count)
        )
        # Offset the membership keys from task IDs and keep this position independent.
        ListTask.objects.create(list=lists[1], task=tasks[0], position=7)
        ListTask.objects.bulk_create(
            ListTask(list=lists[0], task=task, position=i)
            for i, task in enumerate(tasks)
        )
        return board, lists, tasks

    def test_position_updates_are_batched_and_match_reloaded_order(self):
        self.client.force_authenticate(self.owner)
        for count, batches in [(2, 1), (25, 1), (100, 1), (1000, 4)]:
            board, lists, tasks = self.create_rows(count)
            for route, scope, rows in [
                ("lists", {"board": board.pk}, lists),
                ("tasks", {"list": lists[0].pk}, tasks),
            ]:
                with self.subTest(route=route, count=count):
                    ids = [row.pk for row in reversed(rows)]
                    with CaptureQueriesContext(connection) as queries:
                        response = self.client.patch(
                            f"/api/{route}/reorder/",
                            {**scope, "ordered_ids": ids},
                            format="json",
                        )
                    self.assertEqual(response.status_code, 200, response.data)
                    updates = [q for q in queries if q["sql"].startswith("UPDATE")]
                    self.assertEqual(len(updates), batches)
                    self.assertEqual([row["id"] for row in response.data], ids)
                    reload = self.client.get(f"/api/{route}/", scope)
                    self.assertEqual([row["id"] for row in reload.data], ids)
            other = ListTask.objects.get(list=lists[1], task=tasks[0])
            self.assertEqual(other.position, 7)

    def test_duplicates_omissions_and_revoked_access_cannot_write(self):
        board, lists, tasks = self.create_rows(2)
        board.collaborators.add(self.collaborator)
        self.client.force_authenticate(self.collaborator)
        board.collaborators.remove(self.collaborator)
        for route, scope, rows in [
            ("lists", {"board": board.pk}, lists),
            ("tasks", {"list": lists[0].pk}, tasks),
        ]:
            first, second = rows
            for actor, ids, expected in [
                (self.owner, [first.pk, first.pk], 400),
                (self.owner, [second.pk], 400),
                (self.collaborator, [second.pk, first.pk], 403),
            ]:
                with self.subTest(route=route, ids=ids):
                    self.client.force_authenticate(actor)
                    with CaptureQueriesContext(connection) as queries:
                        response = self.client.patch(
                            f"/api/{route}/reorder/",
                            {**scope, "ordered_ids": ids},
                            format="json",
                        )
                    self.assertEqual(response.status_code, expected)
                    self.assertFalse(
                        any(q["sql"].startswith("UPDATE") for q in queries)
                    )

    def test_second_batch_failure_rolls_back_first_batch(self):
        board, lists, tasks = self.create_rows(services.POSITION_BATCH_SIZE + 1)

        def fail_second_update(execute, sql, params, many, context):
            nonlocal updates
            if sql.startswith("UPDATE"):
                updates += 1
                if updates == 2:
                    raise DatabaseError("Batch failed")
            return execute(sql, params, many, context)

        for reorder, parent, rows, positions in [
            (services.reorder_lists, board, lists, board.lists),
            (services.reorder_tasks, lists[0], tasks, lists[0].task_memberships),
        ]:
            with self.subTest(service=reorder.__name__):
                updates = 0
                with connection.execute_wrapper(fail_second_update):
                    with self.assertRaisesRegex(DatabaseError, "Batch failed"):
                        reorder(
                            self.owner, parent.pk, [row.pk for row in reversed(rows)]
                        )
                self.assertEqual(
                    list(positions.order_by("pk").values_list("position", flat=True)),
                    list(range(len(rows))),
                )


class TaskOrderingTests(TaskApiFixtures, APITestCase):
    def test_list_tasks_returns_saved_list_membership_order(self):
        second_task = Task.objects.create(
            text="Second Task",
            description="Second Task Description",
            board=self.board,
            created_by=self.owner,
        )
        self.list.tasks.add(second_task)
        ListTask.objects.filter(list=self.list, task=self.task).update(position=1)
        ListTask.objects.filter(list=self.list, task=second_task).update(position=0)

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/tasks/?list={self.list.id}")

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            [task["id"] for task in response.data],
            [second_task.id, self.task.id],
        )

    def test_reorder_tasks_persists_list_membership_order(self):
        second_task = Task.objects.create(
            text="Second Task",
            description="Second Task Description",
            board=self.board,
            created_by=self.owner,
        )
        self.list.tasks.add(second_task)

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/tasks/reorder/",
            {
                "list": self.list.id,
                "ordered_ids": [second_task.id, self.task.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            [task["id"] for task in response.data],
            [second_task.id, self.task.id],
        )
        self.assertEqual(
            ListTask.objects.get(list=self.list, task=second_task).position,
            0,
        )
        self.assertEqual(
            ListTask.objects.get(list=self.list, task=self.task).position,
            1,
        )

    def test_reorder_tasks_rejects_ids_outside_list(self):
        outside_task = Task.objects.create(
            text="Outside Task",
            description="Outside Task Description",
            board=self.board,
            created_by=self.owner,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/tasks/reorder/",
            {
                "list": self.list.id,
                "ordered_ids": [outside_task.id, self.task.id],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code, status.HTTP_400_BAD_REQUEST, response.data
        )
        self.assertIn("ordered_ids", response.data)

    def test_same_task_can_have_different_positions_in_different_lists(self):
        second_task = Task.objects.create(
            text="Second Task",
            description="Second Task Description",
            board=self.board,
            created_by=self.owner,
        )
        other_list = List.objects.create(
            name="Other List",
            description="Other List Description",
            board=self.board,
            created_by=self.owner,
        )
        self.list.tasks.add(second_task)
        other_list.tasks.add(self.task)
        other_list.tasks.add(second_task)

        self.client.force_authenticate(user=self.owner)
        first_response = self.client.patch(
            "/api/tasks/reorder/",
            {
                "list": self.list.id,
                "ordered_ids": [second_task.id, self.task.id],
            },
            format="json",
        )
        second_response = self.client.patch(
            "/api/tasks/reorder/",
            {
                "list": other_list.id,
                "ordered_ids": [self.task.id, second_task.id],
            },
            format="json",
        )

        self.assertEqual(
            first_response.status_code, status.HTTP_200_OK, first_response.data
        )
        self.assertEqual(
            second_response.status_code,
            status.HTTP_200_OK,
            second_response.data,
        )
        self.assertEqual(
            ListTask.objects.get(list=self.list, task=self.task).position,
            1,
        )
        self.assertEqual(
            ListTask.objects.get(list=other_list, task=self.task).position,
            0,
        )


class ListOrderingTests(ListApiFixtures, APITestCase):
    def test_list_lists_returns_saved_board_order(self):
        second_list = List.objects.create(
            name="Second List",
            description="Second List Description",
            board=self.board,
            created_by=self.owner,
            position=0,
        )
        self.list.position = 1
        self.list.save(update_fields=["position"])

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/lists/?board={self.board.id}")

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            [task["id"] for task in response.data],
            [second_list.id, self.list.id],
        )

    def test_reorder_lists_persists_board_order(self):
        second_list = List.objects.create(
            name="Second List",
            description="Second List Description",
            board=self.board,
            created_by=self.owner,
            position=1,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/lists/reorder/",
            {
                "board": self.board.id,
                "ordered_ids": [second_list.id, self.list.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            [task["id"] for task in response.data],
            [second_list.id, self.list.id],
        )
        self.list.refresh_from_db()
        second_list.refresh_from_db()
        self.assertEqual(second_list.position, 0)
        self.assertEqual(self.list.position, 1)

    def test_reorder_lists_rejects_ids_outside_board(self):
        other_board = Board.objects.create(
            name="Other Board",
            description="Other Board Description",
            created_by=self.owner,
        )
        other_list = List.objects.create(
            name="Other List",
            description="Other List Description",
            board=other_board,
            created_by=self.owner,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/lists/reorder/",
            {
                "board": self.board.id,
                "ordered_ids": [other_list.id, self.list.id],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code, status.HTTP_400_BAD_REQUEST, response.data
        )
        self.assertIn("ordered_ids", response.data)
