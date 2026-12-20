from rest_framework.test import APITestCase

from .. import services
from ..activity import TaskActivity
from .helpers import TaskApiFixtures


class TaskActivityTests(TaskApiFixtures, APITestCase):
    def setUp(self):
        super().setUp()
        self.client.force_authenticate(self.collaborator)
        self.url = f"/api/tasks/{self.task.pk}/"

    def events(self, **params):
        result = self.client.get(self.url + "activity/", params)
        self.assertEqual(result.status_code, 200, result.data)
        return result.data

    def test_comments_persist_separately_and_inherit_current_membership(self):
        snapshot = self.client.get(self.url).data
        for body in ("  ", "X" * 2001):
            self.assertEqual(
                self.client.post(self.url + "comments/", {"body": body}).status_code,
                400,
            )
        response = self.client.post(
            self.url + "comments/", {"body": "  Proof is ready.  "}
        )
        self.assertEqual(response.status_code, 201)
        self.client.force_authenticate(self.owner)
        (comment,) = self.events(kind="comments")["results"]
        self.assertEqual(comment, response.data)
        self.assertEqual(comment["body"], "Proof is ready.")
        self.assertEqual(comment["actor"], self.collaborator.pk)
        self.assertTrue(comment["created_at"])
        saved = self.client.get(self.url).data
        for field in ("description", "status", "updated_at", "updated_by"):
            self.assertEqual(saved[field], snapshot[field])
        self.assertEqual(
            self.client.patch(self.url + "activity/", {"body": "Edit"}).status_code, 405
        )
        self.board.collaborators.remove(self.collaborator)
        self.client.force_authenticate(self.collaborator)
        self.assertEqual(self.client.get(self.url + "activity/").status_code, 404)
        self.assertEqual(
            self.client.post(self.url + "comments/", {"body": "Hello"}).status_code, 404
        )

    def test_status_transitions_ignore_other_fields_rejected_and_noop_edits(self):
        for changes, code in [
            ({"status": "In Progress", "priority": "High"}, 200),
            ({"status": "In Progress"}, 200),
            ({"description": "Approved proof"}, 200),
            ({"priority": "Urgent"}, 400),
            ({"status": "Complete"}, 200),
        ]:
            self.assertEqual(
                self.patch_current_task(self.url, changes).status_code, code
            )
        transitions = self.events(kind="status")["results"]
        self.assertEqual(
            [event["changes"]["status"] for event in transitions],
            [
                {"from": "Not Started", "to": "In Progress"},
                {"from": "In Progress", "to": "Complete"},
            ],
        )
        self.assertEqual(
            transitions[0]["changes"]["priority"], {"from": "Medium", "to": "High"}
        )
        self.assertEqual(transitions[0]["actor"], self.collaborator.pk)
        self.assertEqual(
            [e["kind"] for e in self.events(kind="history")["results"]],
            ["created", "change", "change", "change"],
        )

    def test_partial_save_records_only_persisted_changes(self):
        self.task.text = "Unsaved title"
        self.task.assignee = self.owner
        self.task.due_date = "2028-02-29"
        self.task.save(actor=self.owner, update_fields=["due_date"])
        self.task.save(actor=self.owner, update_fields=["due_date", "assignee_id"])
        _, date, assignment = self.events()["results"]
        self.assertEqual(
            date["changes"], {"due_date": {"from": None, "to": "2028-02-29"}}
        )
        self.assertEqual(
            assignment["changes"],
            {"assignee": {"from": None, "to": {"id": self.owner.pk, "name": "owner"}}},
        )

    def test_membership_diffs_and_automatic_unassignment(self):
        self.patch_current_task(self.url, {"assignee": self.collaborator.pk})
        other = services.create_list(
            self.owner, {"board": self.board, "name": "Proofs", "tasks": [self.task]}
        )
        other = services.update_list(
            self.owner,
            {"tasks": [self.task]},
            other,
            expected_updated_at=other.updated_at,
            expected_revision=services.removal_revision(other),
        )
        services.update_list(
            self.owner,
            {"tasks": []},
            self.list,
            expected_updated_at=self.list.updated_at,
            expected_revision=services.removal_revision(self.list),
        )
        services.delete_list(
            self.owner, other, expected_revision=services.removal_revision(other)
        )
        self.board.collaborators.remove(self.collaborator)
        self.client.force_authenticate(self.owner)
        changes = self.events(kind="history")["results"]
        memberships = [e["changes"]["list"] for e in changes if "list" in e["changes"]]
        self.assertEqual(
            memberships,
            [
                {"from": None, "to": {"id": other.pk, "name": "Proofs"}},
                {"from": {"id": self.list.pk, "name": self.list.name}, "to": None},
                {"from": {"id": other.pk, "name": "Proofs"}, "to": None},
            ],
        )
        last = changes[-1]
        self.assertEqual(last["source"], "system")
        self.assertIsNone(last["actor"])
        self.assertEqual(
            last["changes"]["assignee"]["from"]["id"], self.collaborator.pk
        )

    def test_cursor_pages_preserve_order_and_legacy_tasks_have_no_invented_events(self):
        self.task.activity.all().delete()
        self.assertEqual(self.events()["results"], [])
        for index in range(33):
            services.add_task_comment(self.owner, self.task, str(index))
        recent = self.events()
        self.assertTrue(recent["has_more"])
        self.assertEqual(recent["results"][0]["body"], "3")
        older = self.events(before=recent["results"][0]["id"])
        self.assertEqual([e["body"] for e in older["results"]], ["0", "1", "2"])
        self.assertFalse(older["has_more"])
        self.assertEqual(self.events(after=recent["results"][-1]["id"])["results"], [])
        forward = self.events(after=0)
        self.assertTrue(forward["has_more"])
        self.assertEqual(forward["results"][0]["body"], "0")
        self.assertEqual(
            self.client.get(self.url + "activity/", {"before": -1}).status_code, 400
        )
        self.assertEqual(TaskActivity.objects.filter(task=self.task).count(), 33)
