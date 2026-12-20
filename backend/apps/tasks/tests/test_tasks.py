"""Task creation, partial updates and status changes."""

from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.notifications.models import Notification

from ..models import Task, TaskStatus
from .helpers import TaskApiFixtures


class TaskLifecycleTests(TaskApiFixtures, APITestCase):
    def test_two_editors_cannot_overwrite_or_delete_a_newer_task(self):
        url = f"/api/tasks/{self.task.pk}/"
        self.client.force_authenticate(self.owner)
        original = self.client.get(url).data["updated_at"]
        self.client.force_authenticate(self.collaborator)
        changed = self.client.patch(
            url, {"text": "New version", "expected_updated_at": original}, format="json"
        )
        self.assertEqual(changed.status_code, 200)
        activity = list(self.task.activity.values())
        notifications = list(Notification.objects.values())
        self.assertTrue(activity)
        self.assertTrue(notifications)
        stale = {"expected_updated_at": original}
        for actor in (self.owner, self.collaborator):
            self.client.force_authenticate(actor)
            for draft in (
                {"text": "Stale"},
                {"description": "Partial"},
                {"status": "Complete"},
            ):
                response = self.client.patch(url, {**draft, **stale}, format="json")
                self.assertEqual(response.status_code, 409, response.data)
            self.assertEqual(
                self.client.delete(url, query_params=stale).status_code, 409
            )
        self.assertEqual(list(self.task.activity.values()), activity)
        self.assertEqual(list(Notification.objects.values()), notifications)
        self.assertTrue(self.list.tasks.filter(pk=self.task.pk).exists())
        latest = self.client.get(url).data
        self.assertEqual(latest, changed.data)
        self.client.force_authenticate(self.owner)
        saved = self.client.patch(
            url,
            {"text": "Reviewed", "expected_updated_at": latest["updated_at"]},
            format="json",
        )
        self.assertEqual(saved.status_code, 200)
        reviewed = {"expected_updated_at": saved.data["updated_at"]}
        self.assertEqual(
            self.client.delete(url, query_params=reviewed).status_code, 204
        )
        self.assertEqual(
            self.client.delete(url, query_params=reviewed).status_code, 404
        )
        self.assertEqual(
            Notification.objects.filter(
                event_type=Notification.EVENT_TASK_DELETED
            ).count(),
            1,
        )

    def test_revision_required_and_lost_access_hides_conflicts(self):
        url = f"/api/tasks/{self.task.pk}/"
        self.client.force_authenticate(self.collaborator)
        for args in (
            {},
            {"expected_updated_at": "invalid"},
            {"expected_updated_at": "2026-08-10"},
        ):
            self.assertEqual(
                self.client.patch(
                    url, {"text": "Rejected", **args}, format="json"
                ).status_code,
                400,
            )
            self.assertEqual(
                self.client.delete(url, query_params=args).status_code, 400
            )
        stamp = self.task.updated_at.isoformat()
        self.assertEqual(
            self.client.delete(
                url, query_params={"expected_updated_at": [stamp, stamp]}
            ).status_code,
            400,
        )
        self.board.collaborators.remove(self.collaborator)
        stale = {"expected_updated_at": "2026-01-01T00:00:00Z"}
        self.assertEqual(
            self.client.patch(
                url, {"text": "Rejected", **stale}, format="json"
            ).status_code,
            404,
        )
        self.assertEqual(self.client.delete(url, query_params=stale).status_code, 404)
        self.task.refresh_from_db()
        self.assertEqual(self.task.text, "Owner Task")

    def test_status_filters_use_last_update_and_include_the_24_hour_boundary(self):
        self.client.force_authenticate(user=self.owner)
        now = timezone.now()
        cutoff = now - timedelta(hours=24)
        earlier = cutoff - timedelta(microseconds=1)
        progress, edited, archived = [
            Task.objects.create(
                board=self.board, created_by=self.owner, text=label, status=task_status
            )
            for label, task_status in (
                ("Working", TaskStatus.IN_PROGRESS),
                ("Edited after completion", TaskStatus.COMPLETE),
                ("Archived", TaskStatus.COMPLETE),
            )
        ]
        self.list.tasks.add(progress, edited, archived)
        Task.objects.filter(board=self.board).update(updated_at=earlier)
        Task.objects.filter(pk__in=[edited.pk, archived.pk]).update(
            completed_at=earlier
        )
        Task.objects.filter(pk=edited.pk).update(updated_at=cutoff)
        open_ids = {self.task.pk, progress.pk}
        closed_ids = {edited.pk, archived.pk}
        recent_ids = open_ids | {edited.pk}
        with patch("apps.tasks.services.timezone.now", return_value=now):
            for scope in ({"board": self.board.pk}, {"list": self.list.pk}):
                for query, expected in (
                    ({}, recent_ids),
                    ({"status": "open_or_recent"}, recent_ids),
                    ({"status": "open"}, open_ids),
                    ({"status": "closed"}, closed_ids),
                    ({"status": "all"}, open_ids | closed_ids),
                ):
                    with self.subTest(scope=scope, query=query):
                        response = self.client.get("/api/tasks/", scope | query)
                        self.assertEqual(response.status_code, 200)
                        self.assertCountEqual(
                            [row["id"] for row in response.data], expected
                        )
        for invalid in ("", "unknown"):
            response = self.client.get("/api/tasks/", {"status": invalid})
            self.assertEqual(response.status_code, 400)
            self.assertIn("status", response.data)

        detail = f"/api/tasks/{archived.pk}/"
        self.assertEqual(self.client.get(detail).status_code, 200)
        response = self.patch_current_task(detail, {"text": "Edited today"})
        self.assertEqual(response.status_code, 200)
        rows = self.client.get("/api/tasks/", {"board": self.board.pk}).data
        self.assertIn(archived.pk, [row["id"] for row in rows])

    def test_collaborator_can_create_task_directly_in_shared_board(self):
        self.client.force_authenticate(user=self.collaborator)
        response = self.client.post(
            "/api/tasks/",
            {
                "text": "Board Scoped Task",
                "description": "Created directly in shared board",
                "board": self.board.id,
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            f"Expected collaborator to create board-scoped task, got {response.status_code}: {response.data}",
        )
        task = Task.objects.get(id=response.data.get("id"))
        self.assertEqual(task.board_id, self.board.id)

        self.client.force_authenticate(user=self.owner)
        retrieve_response = self.client.get(f"/api/tasks/{task.id}/")
        self.assertEqual(
            retrieve_response.status_code,
            status.HTTP_200_OK,
            f"Expected owner to retrieve collaborator-created board task, got {retrieve_response.status_code}: {retrieve_response.data}",
        )

    def test_create_task_as_collaborator(self):
        self.client.force_authenticate(user=self.collaborator)
        response = self.client.post(
            "/api/tasks/",
            {
                "text": "Collaborator Task",
                "description": "Created by Collaborator",
                "list": self.list.id,
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            f"Expected 201 for collaborator task create, got {response.status_code}: {response.data}",
        )
        task = Task.objects.get(id=response.data.get("id"))
        self.assertEqual(
            task.board,
            self.board,
            f"Expected task board to match list board, got {task.board_id}",
        )
        self.assertEqual(
            task.created_by,
            self.collaborator,
            f"Expected collaborator to be creator, got {task.created_by_id}",
        )

    def test_create_task_missing_task(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/tasks/",
            {"description": "No Task Supplied", "list": self.list.id},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            f"Expected 400 when task is missing, got {response.status_code}: {response.data}",
        )
        self.assertEqual(
            response.data.get("text"),
            ["This field is required."],
            f"Unexpected error body when task is missing: {response.data}",
        )

    def test_create_task_missing_list(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/tasks/",
            {"text": "Missing List", "description": "No List Supplied"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            f"Expected 400 when list is missing, got {response.status_code}: {response.data}",
        )
        self.assertEqual(
            response.data.get("list"),
            ["This field is required when board is not provided."],
            f"Unexpected error body when list is missing: {response.data}",
        )

    def test_patch_task_allows_partial_update_without_resupplying_scope(self):
        self.client.force_authenticate(user=self.owner)
        response = self.patch_current_task(
            f"/api/tasks/{self.task.id}/", {"description": "Updated Description"}
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            f"Expected 200 when patching task without scope fields, got {response.status_code}: {response.data}",
        )
        self.task.refresh_from_db()
        self.assertEqual(self.task.description, "Updated Description")

    def test_task_status_defaults_not_started_and_can_be_updated(self):
        self.client.force_authenticate(user=self.owner)

        retrieve_response = self.client.get(f"/api/tasks/{self.task.id}/")
        self.assertEqual(
            retrieve_response.status_code,
            status.HTTP_200_OK,
            f"Expected 200 retrieving task, got {retrieve_response.status_code}: {retrieve_response.data}",
        )
        self.assertEqual(retrieve_response.data.get("status"), TaskStatus.NOT_STARTED)

        update_response = self.patch_current_task(
            f"/api/tasks/{self.task.id}/", {"status": TaskStatus.COMPLETE}
        )

        self.assertEqual(
            update_response.status_code,
            status.HTTP_200_OK,
            f"Expected 200 updating task status, got {update_response.status_code}: {update_response.data}",
        )
        self.assertEqual(update_response.data.get("status"), TaskStatus.COMPLETE)
        self.task.refresh_from_db()
        self.assertEqual(self.task.status, TaskStatus.COMPLETE)
        completed_at = update_response.data["completed_at"]
        self.assertIsNotNone(completed_at)
        url = f"/api/tasks/{self.task.id}/"
        edit = self.patch_current_task(url, {"text": "Renamed", "completed_at": None})
        self.assertEqual(edit.data["completed_at"], completed_at)
        reopened = self.patch_current_task(url, {"status": TaskStatus.IN_PROGRESS})
        self.assertIsNone(reopened.data["completed_at"])
        finished = self.patch_current_task(url, {"status": TaskStatus.COMPLETE})
        self.assertGreater(finished.data["completed_at"], completed_at)

    def test_task_status_allows_in_progress(self):
        self.client.force_authenticate(user=self.owner)
        response = self.patch_current_task(
            f"/api/tasks/{self.task.id}/", {"status": TaskStatus.IN_PROGRESS}
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            f"Expected 200 updating task status to in progress, got {response.status_code}: {response.data}",
        )
        self.assertEqual(response.data.get("status"), TaskStatus.IN_PROGRESS)

    def test_only_current_task_route_and_fields_are_available(self):
        self.client.force_authenticate(user=self.owner)

        api_root = self.client.get("/api/")
        self.assertIn("tasks", api_root.data)
        self.assertNotIn("notes", api_root.data)
        self.assertEqual(
            self.client.get("/api/notes/").status_code, status.HTTP_404_NOT_FOUND
        )
        self.assertEqual(
            self.client.post(
                "/api/notes/", {"note": "Removed", "list": self.list.pk}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        response = self.client.get(f"/api/tasks/{self.task.pk}/")
        self.assertEqual(response.data["text"], self.task.text)
        self.assertNotIn("note", response.data)

    def test_task_writes_reject_old_field_with_or_without_current_field(self):
        self.client.force_authenticate(user=self.owner)
        expected_task_count = Task.objects.count()

        for payload in ({"note": "Removed"}, {"note": "Removed", "text": "Changed"}):
            with self.subTest(payload=payload):
                created = self.client.post(
                    "/api/tasks/", {"list": self.list.pk, **payload}, format="json"
                )
                updated = self.client.patch(
                    f"/api/tasks/{self.task.pk}/", payload, format="json"
                )
                for response in (created, updated):
                    self.assertEqual(
                        response.status_code, status.HTTP_400_BAD_REQUEST, response.data
                    )
                    self.assertIn("note", response.data)

        self.task.refresh_from_db()
        self.assertEqual(self.task.text, "Owner Task")
        self.assertEqual(Task.objects.count(), expected_task_count)

    def test_list_writes_reject_old_membership_field_with_or_without_tasks(self):
        self.client.force_authenticate(user=self.owner)

        for payload in ({"notes": []}, {"notes": [], "tasks": []}):
            with self.subTest(payload=payload):
                created = self.client.post(
                    "/api/lists/",
                    {"name": "Changed", "board": self.board.pk, **payload},
                    format="json",
                )
                updated = self.client.patch(
                    f"/api/lists/{self.list.pk}/", payload, format="json"
                )
                for response in (created, updated):
                    self.assertEqual(
                        response.status_code, status.HTTP_400_BAD_REQUEST, response.data
                    )
                    self.assertIn("notes", response.data)

        response = self.client.get(f"/api/lists/{self.list.pk}/")
        self.assertEqual(response.data["tasks"], [self.task.pk])
        self.assertNotIn("notes", response.data)
        self.assertFalse(self.board.lists.filter(name="Changed").exists())
