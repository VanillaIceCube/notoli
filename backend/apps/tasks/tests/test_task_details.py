from rest_framework.test import APITestCase

from ..models import Board, Task, TaskStatus
from .helpers import TaskApiFixtures


class TaskDetailsTests(TaskApiFixtures, APITestCase):
    def setUp(self):
        super().setUp()
        self.client.force_authenticate(user=self.collaborator)
        self.task_url = f"/api/tasks/{self.task.pk}/"

    def test_new_task_defaults_to_medium_priority(self):
        response = self.client.post(
            "/api/tasks/", {"list": self.list.pk, "text": "Review draft"}, format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["priority"], "Medium")

    def test_details_round_trip_and_clear_independently(self):
        details = {
            "text": "Send proposal",
            "description": "Include the estimate.",
            "due_date": "2028-02-29",
            "assignee": self.owner.pk,
            "priority": "Very High",
        }
        response = self.client.post(
            "/api/tasks/", {"list": self.list.pk, **details}, format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        url = f"/api/tasks/{response.data['id']}/"
        ticket = self.client.get(url).data
        self.assertEqual({key: ticket[key] for key in details}, details)
        self.assertEqual(ticket["assignee_name"], self.owner.username)
        self.assertEqual(ticket["created_by"], self.collaborator.pk)
        self.assertEqual(ticket["updated_by"], self.collaborator.pk)
        self.assertEqual(ticket["list"], self.list.pk)
        self.assertEqual(ticket["list_name"], self.list.name)
        self.assertEqual(ticket["board"], self.board.pk)
        self.assertNotIn("lists", ticket)
        self.assertNotIn("due_time", ticket)
        response = self.patch_current_task(
            url, {"assignee": self.collaborator.pk, "text": "Review proposal"}
        )
        self.assertEqual(response.data["assignee_name"], self.collaborator.username)
        self.assertEqual(response.data["due_date"], "2028-02-29")
        self.assertEqual(response.data["priority"], "Very High")
        response = self.patch_current_task(
            url, {"description": "", "assignee": None, "priority": "Very Low"}
        )
        self.assertEqual(response.data["priority"], "Very Low")
        self.assertEqual(response.data["due_date"], "2028-02-29")
        self.assertIsNone(response.data["assignee_name"])
        self.assertEqual(response.data["description"], "")
        response = self.patch_current_task(url, {"due_date": None})
        self.assertIsNone(response.data["due_date"])
        self.assertEqual(self.client.get(url).data["priority"], "Very Low")
        self.assertEqual(response.data["text"], "Review proposal")
        self.assertTrue(self.list.tasks.filter(pk=ticket["id"]).exists())

    def test_completion_records_the_actor_and_survives_edits_until_reopened(self):
        closed = self.patch_current_task(
            self.task_url,
            {
                "status": "Complete",
                "assignee": self.owner.pk,
                "completed_by": self.owner.pk,
                "updated_by": self.owner.pk,
            },
        )
        self.assertEqual(closed.status_code, 200, closed.data)
        self.assertEqual(closed.data["completed_by"], self.collaborator.pk)
        self.assertEqual(closed.data["updated_by"], self.collaborator.pk)
        self.assertEqual(closed.data["updated_by_name"], self.collaborator.username)
        self.assertEqual(closed.data["completed_by_name"], self.collaborator.username)
        self.assertEqual(closed.data["created_by"], self.owner.pk)
        self.assertEqual(closed.data["assignee"], self.owner.pk)
        self.client.force_authenticate(user=self.owner)
        edited = self.patch_current_task(
            self.task_url, {"text": "Archived copy", "status": "Complete"}
        )
        self.assertEqual(edited.data["completed_by"], self.collaborator.pk)
        self.assertEqual(edited.data["updated_by"], self.owner.pk)
        self.assertEqual(edited.data["created_by_name"], self.owner.username)
        self.assertEqual(edited.data["completed_at"], closed.data["completed_at"])
        self.board.collaborators.remove(self.collaborator)
        self.assertEqual(
            self.client.get(self.task_url).data["completed_by"], self.collaborator.pk
        )
        reopened = self.patch_current_task(self.task_url, {"status": "In Progress"})
        for field in ("completed_at", "completed_by", "completed_by_name"):
            self.assertIsNone(reopened.data[field])
        closed_again = self.patch_current_task(self.task_url, {"status": "Complete"})
        self.assertEqual(closed_again.data["completed_by"], self.owner.pk)

    def test_cancelled_closes_and_blocked_reopens(self):
        for status, closed in (
            ("Blocked", False),
            ("Cancelled", True),
            ("Blocked", False),
        ):
            response = self.patch_current_task(self.task_url, {"status": status})
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(response.data["status"], status)
            self.assertEqual(bool(response.data["completed_at"]), closed)
            self.assertEqual(
                response.data["completed_by"], self.collaborator.pk if closed else None
            )
            for state in ("open", "closed"):
                tasks = self.client.get(
                    "/api/tasks/", {"list": self.list.pk, "status": state}
                ).data
                self.assertEqual(
                    any(item["id"] == self.task.pk for item in tasks),
                    closed == (state == "closed"),
                )

    def test_completed_on_creation_and_previously_unattributed_completions(self):
        created = self.client.post(
            "/api/tasks/",
            {"list": self.list.pk, "text": "Already done", "status": "Complete"},
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["completed_by"], self.collaborator.pk)
        self.task.status = TaskStatus.COMPLETE
        self.task.save(update_fields=["status"])
        previous_time = self.task.completed_at
        result = self.patch_current_task(
            self.task_url, {"description": "Updated after completion"}
        )
        self.assertEqual(result.status_code, 200, result.data)
        self.assertIsNone(result.data["completed_by"])
        self.task.refresh_from_db()
        self.assertEqual(self.task.completed_at, previous_time)

    def test_invalid_detail_values_leave_task_unchanged(self):
        self.task_only_collaborator.is_active = False
        self.task_only_collaborator.save()
        self.board.collaborators.add(self.task_only_collaborator)
        options = self.client.get(f"/api/boards/{self.board.pk}/").data[
            "eligible_assignees"
        ]
        self.assertCountEqual(
            [user["id"] for user in options], [self.owner.pk, self.collaborator.pk]
        )
        for field, bad_value in (
            ("priority", "Urgent"),
            ("priority", ""),
            ("priority", None),
            ("due_date", "2027-02-29"),
            ("due_date", "2028-02-29T23:00:00Z"),
            ("due_time", "09:00"),
            ("assignee", self.outsider.pk),
            ("assignee", self.task_only_collaborator.pk),
            ("assignee", 999999),
        ):
            with self.subTest(field=field, bad_value=bad_value):
                response = self.patch_current_task(
                    self.task_url, {field: bad_value, "text": "Rejected"}
                )
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn(field, response.data)
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(
            self.client.patch(
                self.task_url,
                {
                    "assignee": self.owner.pk,
                    "expected_updated_at": self.task.updated_at.isoformat(),
                },
                format="json",
            ).status_code,
            404,
        )
        self.task.refresh_from_db()
        self.assertIsNone(self.task.assignee_id)
        self.assertEqual(self.task.priority, "Medium")
        self.assertEqual(self.task.text, "Owner Task")

    def test_removing_member_clears_only_assignments_on_boards_they_leave(self):
        other = Board.objects.create(name="Other", created_by=self.collaborator)
        other_task = Task.objects.create(
            list=other.lists.create(name="Other", created_by=self.collaborator),
            created_by=self.collaborator,
            text="Keep",
            assignee=self.collaborator,
        )
        self.patch_current_task(self.task_url, {"assignee": self.collaborator.pk})
        self.client.force_authenticate(user=self.owner)
        board_url = f"/api/boards/{self.board.pk}/"
        removed = self.client.delete(
            f"{board_url}collaborators/{self.collaborator.pk}/"
        )
        self.assertEqual(removed.status_code, 200)
        task = self.client.get(self.task_url).data
        self.assertIsNone(task["assignee"])
        self.assertEqual(task["updated_by"], self.owner.pk)
        self.assertEqual(
            [u["id"] for u in self.client.get(board_url).data["eligible_assignees"]],
            [self.owner.pk],
        )
        other_task.refresh_from_db()
        self.assertEqual(other_task.assignee_id, self.collaborator.pk)
        self.assertEqual(
            self.patch_current_task(
                self.task_url, {"assignee": self.collaborator.pk}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.patch_current_task(
                self.task_url, {"assignee": self.owner.pk}
            ).status_code,
            200,
        )
        self.client.force_authenticate(user=self.collaborator)
        self.assertEqual(self.client.get(self.task_url).status_code, 404)

    def test_owner_transfer_keeps_assignments_for_members_who_still_have_access(self):
        self.board.created_by = self.collaborator
        self.board.save()
        self.client.force_authenticate(user=self.owner)
        self.patch_current_task(self.task_url, {"assignee": self.owner.pk})
        board_url = f"/api/boards/{self.board.pk}/"
        changed = self.client.patch(
            board_url,
            {
                "owner": self.collaborator.pk,
                "collaborators": [self.owner.pk],
                "expected_updated_at": self.board.updated_at.isoformat(),
                "expected_revision": self.client.get(board_url).data["revision"],
            },
            format="json",
        )
        self.assertEqual(changed.status_code, 200, changed.data)
        self.task.refresh_from_db()
        self.assertEqual(self.task.assignee_id, self.owner.pk)
        self.owner.collaborating_boards.remove(self.board)
        self.task.refresh_from_db()
        self.assertIsNone(self.task.assignee_id)
        self.assertIsNone(self.task.updated_by_id)

    def test_deactivated_assignee_is_cleared_and_other_members_can_still_edit(self):
        self.patch_current_task(self.task_url, {"assignee": self.collaborator.pk})
        self.collaborator.is_active = False
        self.collaborator.save(update_fields=["is_active"])
        self.client.force_authenticate(user=self.owner)
        result = self.patch_current_task(self.task_url, {"text": "Revisit"})
        self.assertEqual(result.status_code, 200, result.data)
        self.assertIsNone(result.data["assignee"])
