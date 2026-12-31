"""List membership preserves task identity and immutable board boundaries."""

from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from rest_framework import status
from rest_framework.test import APITestCase

from ..models import Board, List, Task
from .helpers import TaskApiFixtures


class TaskMembershipTests(TaskApiFixtures, APITestCase):
    def test_list_tasks_filters_by_list(self):
        other_list = List.objects.create(
            name="Other List",
            description="Other List Description",
            board=self.board,
            created_by=self.owner,
        )
        other_task = Task.objects.create(
            text="Other Task",
            description="Other Task Description",
            list=other_list,
            created_by=self.owner,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/tasks/?list={self.list.id}")

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            f"Expected 200 for filtered task list, got {response.status_code}: {response.data}",
        )
        response_ids = {task["id"] for task in response.data}
        self.assertNotIn(other_task.pk, response_ids)
        self.assertIn(
            self.task.id,
            response_ids,
            f"Expected task from list to be listed: {response.data}",
        )
        self.assertEqual(
            len(response_ids),
            1,
            f"Expected only one task in filtered response, got {response.data}",
        )

    def test_changing_list_or_board_rejects_the_whole_edit(self):
        self.client.force_authenticate(self.owner)
        other = self.board.lists.create(name="Other", created_by=self.owner)
        private = Board.objects.create(name="Private", created_by=self.outsider)
        forbidden = private.lists.create(name="Personal", created_by=self.outsider)
        for fields, code in [
            ({"list": other.pk}, 400),
            ({"list": None}, 400),
            ({"list": forbidden.pk}, 403),
            ({"board": private.pk}, 400),
            ({"lists": [self.list.pk, other.pk]}, 400),
        ]:
            with self.subTest(fields=fields):
                response = self.patch_current_task(
                    f"/api/tasks/{self.task.pk}/", {**fields, "text": "Changed"}
                )
                self.assertEqual(response.status_code, code, response.data)
                self.task.refresh_from_db()
                self.assertEqual(self.task.list, self.list)
                self.assertEqual(self.task.text, "Owner Task")

    def test_task_requires_list_in_database(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Task.objects.filter(pk=self.task.pk).update(list_id=None)

    def test_deleting_populated_list_is_blocked_even_in_bulk(self):
        for delete in (self.list.delete, List.objects.filter(pk=self.list.pk).delete):
            with self.assertRaises(ProtectedError), transaction.atomic():
                delete()
            self.assertTrue(self.list.tasks.filter(pk=self.task.pk).exists())

    def test_invalid_creation_is_atomic(self):
        self.client.force_authenticate(self.owner)
        before = Task.objects.count()
        for fields in (
            {},
            {"board": self.board.pk},
            {"list": None},
            {"list": self.list.pk, "board": self.board.pk},
            {"list": [self.list.pk]},
            {"list": self.list.pk, "lists": [self.list.pk]},
        ):
            with self.subTest(fields=fields):
                result = self.client.post(
                    "/api/tasks/", dict(text="Invalid", **fields), format="json"
                )
                self.assertEqual(result.status_code, 400, result.data)
                self.assertEqual(Task.objects.count(), before)
