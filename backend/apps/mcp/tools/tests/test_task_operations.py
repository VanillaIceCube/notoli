"""Core task tools enforce scopes, access, validation and pagination."""

# ruff: noqa: E402 -- skip before importing optional OAuth ORM models.
from datetime import timedelta
from unittest import SkipTest
from uuid import uuid4

from django.conf import settings

if not settings.MCP_ENABLED:
    raise SkipTest("Run the enabled app-owned OAuth profile")


from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied
from django.test import TestCase
from django.utils import timezone
from oauth2_provider.models import AccessToken

from apps.notifications.models import Notification
from apps.tasks.models import Board, Task, TaskStatus
from apps.tasks.models import List as TaskList

from .helpers import execute_action as execute
from .helpers import make_client, make_token


class TaskToolTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            "tool-user", email="tools@example.com"
        )
        self.other = get_user_model().objects.create_user(
            "other-user", email="other@example.com"
        )
        self.app = make_client()
        make_token(self.user, self.app)
        self.board = Board.objects.create(
            name="Shared", owner=self.other, created_by=self.other
        )
        self.board.collaborators.add(self.user)
        self.board_list = TaskList.objects.create(
            name="Groceries", board=self.board, created_by=self.user
        )

    def call(self, operation, **arguments):
        return execute("test-access", operation, **arguments)

    def test_discovery_create_complete_and_notifications(self):
        boards = self.call("list_boards", query="Shared", limit=1, offset=0)["results"]
        self.assertEqual([board["id"] for board in boards], [self.board.pk])
        self.assertNotIn("collaborators_details", boards[0])
        self.assertEqual(
            self.call("list_lists", board_id=self.board.pk, limit=50, offset=0)[
                "results"
            ][0]["id"],
            self.board_list.pk,
        )
        task = self.call(
            "add_task",
            list_id=self.board_list.pk,
            text="Buy milk",
            description="Two cartons",
        )
        self.assertEqual(Task.objects.get(pk=task["id"]).created_by, self.user)
        self.assertTrue(self.board_list.tasks.filter(pk=task["id"]).exists())
        updated = self.call(
            "update_task",
            list_id=self.board_list.pk,
            task_id=task["id"],
            expected_updated_at=task["updated_at"],
            text=None,
            description=None,
            status="Complete",
        )
        self.assertEqual(updated["status"], "Complete")
        history = Task.objects.get(pk=task["id"]).activity.order_by("pk")
        self.assertEqual(
            list(history.values_list("kind", "source", "actor_id")),
            [("created", "mcp", self.user.pk), ("change", "mcp", self.user.pk)],
        )
        self.assertEqual(
            history.last().changes["status"], {"from": "Not Started", "to": "Complete"}
        )
        self.assertEqual(
            self.call("get_tasks", list_id=self.board_list.pk, limit=50, offset=0)[
                "results"
            ][0]["id"],
            task["id"],
        )
        events = set(
            Notification.objects.filter(
                recipient=self.other, task_id=task["id"]
            ).values_list("event_type", flat=True)
        )
        self.assertEqual(
            events, {Notification.EVENT_TASK_CREATED, Notification.EVENT_TASK_COMPLETED}
        )

    def test_mcp_edit_invalidates_web_drafts_and_replay_does_not_write_twice(self):
        from rest_framework.test import APIClient

        task = self.call("add_task", list_id=self.board_list.pk, text="Original")
        web = APIClient()
        web.force_authenticate(self.other)
        url = f"/api/tasks/{task['id']}/"
        version = web.get(url).data["updated_at"]
        request = dict(
            list_id=self.board_list.pk,
            task_id=task["id"],
            request_id=str(uuid4()),
            expected_updated_at=task["updated_at"],
            text="New",
        )
        result = self.call("update_task", **request)
        self.assertTrue(self.call("update_task", **request)["replayed"])
        for operation, scope in (
            ("update_task", {"list_id": self.board_list.pk}),
            ("update_board_task", {"board_id": self.board.pk}),
        ):
            with self.assertRaisesRegex(ValueError, "task changed"):
                self.call(
                    operation,
                    **scope,
                    task_id=task["id"],
                    status="Complete",
                    expected_updated_at=task["updated_at"],
                )
        stale = {"expected_updated_at": version}
        self.assertEqual(
            web.patch(url, {**stale, "text": "Old"}, format="json").status_code, 409
        )
        self.assertEqual(web.delete(url, query_params=stale).status_code, 409)
        current = Task.objects.get(pk=task["id"])
        self.assertEqual(current.updated_at.isoformat(), result["updated_at"])
        self.assertEqual(current.text, "New")
        self.assertEqual(
            Notification.objects.filter(
                event_type=Notification.EVENT_TASK_UPDATED, task=current
            ).count(),
            1,
        )

    def test_shared_comments_history_and_retries(self):
        task = self.call(
            "add_task",
            list_id=self.board_list.pk,
            text="Review",
            status="In Progress",
        )
        target = {"board_id": self.board.pk, "task_id": task["id"]}
        request = {
            **target,
            "request_id": str(uuid4()),
            "body": "  Waiting for feedback  ",
        }
        posted = self.call("add_task_comment", **request)
        self.assertTrue(self.call("add_task_comment", **request)["replayed"])
        self.assertEqual(posted["actor"], self.user.pk)
        self.assertEqual(posted["source"], "mcp")
        edited = self.call(
            "update_board_task",
            **target,
            expected_updated_at=task["updated_at"],
            priority="High",
            assignee=self.other.pk,
        )
        closed = self.call(
            "update_board_task",
            **target,
            expected_updated_at=edited["updated_at"],
            status="Cancelled",
        )
        self.assertEqual(closed["completed_by"], self.user.pk)

        make_token(self.other, self.app, "reader", scope="notoli:read")

        def read(kind, offset=0):
            return execute(
                "reader",
                "get_task_activity",
                **target,
                kind=kind,
                limit=2,
                offset=offset,
            )

        comments = read("comments")["results"]
        self.assertEqual([row["body"] for row in comments], ["Waiting for feedback"])
        first = read("history")
        self.assertEqual(
            [row["kind"] for row in first["results"]], ["created", "change"]
        )
        self.assertEqual(first["next_offset"], 2)
        changes = first["results"][1]["changes"]
        self.assertEqual(changes["assignee"]["to"]["id"], self.other.pk)
        self.assertEqual(changes["priority"]["to"], "High")
        last = read("history", first["next_offset"])
        self.assertIsNone(last["next_offset"])
        self.assertEqual(last, read("status"))
        self.assertEqual(
            last["results"][0]["changes"]["status"],
            {"from": "In Progress", "to": "Cancelled"},
        )
        with self.assertRaises(PermissionDenied):
            execute("reader", "add_task_comment", **target, body="Not allowed")

        self.board.collaborators.remove(self.user)
        with self.assertRaises(PermissionDenied):
            self.call("get_task_activity", **target, kind="all", limit=10, offset=0)
        with self.assertRaises(PermissionDenied):
            self.call("add_task_comment", **request)
        with self.assertRaises(PermissionDenied):
            self.call("add_task_comment", **target, body="No longer shared")

    def test_long_unicode_comments_page_without_losing_text(self):
        task = self.call(
            "add_task", list_id=self.board_list.pk, text="Review", status="Complete"
        )
        self.assertEqual(task["completed_by"], self.user.pk)
        target = {"board_id": self.board.pk, "task_id": task["id"]}
        bodies = ["📚" * 2000, "文" * 2000]
        for body in bodies:
            posted = self.call("add_task_comment", **target, body=body)
            self.assertEqual(posted["body"], body)
        first = self.call(
            "get_task_activity", **target, kind="comments", limit=50, offset=0
        )
        self.assertEqual(first["results"][0]["body"], bodies[0])
        self.assertEqual(first["next_offset"], 1)
        last = self.call(
            "get_task_activity", **target, kind="comments", limit=50, offset=1
        )
        self.assertEqual(last["results"][0]["body"], bodies[1])
        self.assertIsNone(last["next_offset"])

    def test_comment_validation_and_board_boundary(self):
        task = self.call("add_task", list_id=self.board_list.pk, text="Review")
        for body in ("  ", "a" * 2001):
            with self.assertRaises(ValueError):
                self.call(
                    "add_task_comment",
                    board_id=self.board.pk,
                    task_id=task["id"],
                    body=body,
                )
        with self.assertRaises(PermissionDenied):
            self.call(
                "add_task_comment",
                board_id=Board.objects.get(owner=self.user).pk,
                task_id=task["id"],
                body="Wrong board",
            )

    def test_cross_user_removed_collaborator_and_scope_blocked(self):
        outsider_list = (
            TaskList.objects.filter(board__owner=self.other)
            .exclude(pk=self.board_list.pk)
            .first()
        )
        with self.assertRaises(PermissionDenied):
            self.call("get_tasks", list_id=outsider_list.pk, limit=50, offset=0)
        self.board.collaborators.remove(self.user)
        for operation in ("get_tasks", "add_task"):
            with self.assertRaises(PermissionDenied):
                self.call(
                    operation,
                    list_id=self.board_list.pk,
                    **(
                        {"limit": 50, "offset": 0}
                        if operation == "get_tasks"
                        else {"text": "Forbidden", "description": ""}
                    ),
                )
        self.board.collaborators.add(self.user)
        AccessToken.objects.filter(user=self.user).update(scope="notoli:read")
        with self.assertRaises(PermissionDenied):
            self.call(
                "add_task", list_id=self.board_list.pk, text="Forbidden", description=""
            )

    def test_status_filters_apply_before_board_and_list_pagination(self):
        old, working, recent = [
            Task.objects.create(
                list=self.board_list,
                created_by=self.user,
                text=label,
                status=task_status,
            )
            for label, task_status in (
                ("Older completion", TaskStatus.COMPLETE),
                ("Working", TaskStatus.IN_PROGRESS),
                ("Recent edit", TaskStatus.COMPLETE),
            )
        ]
        earlier = timezone.now() - timedelta(days=2)
        Task.objects.filter(pk=old.pk).update(completed_at=earlier, updated_at=earlier)
        Task.objects.filter(pk=recent.pk).update(completed_at=earlier)
        Task.objects.filter(pk=recent.pk).update(position=0)
        Task.objects.filter(pk=old.pk).update(position=1)
        Task.objects.filter(pk=working.pk).update(position=2)

        for tool, scope, in_order in (
            ("get_tasks", {"list_id": self.board_list.pk}, [recent, old, working]),
            ("list_board_tasks", {"board_id": self.board.pk}, [old, working, recent]),
        ):
            for query, included in (
                ({}, [working, recent]),
                ({"status": "open_or_recent"}, [working, recent]),
                ({"status": "open"}, [working]),
                ({"status": "closed"}, [old, recent]),
                ({"status": "all"}, in_order),
            ):
                expected = [task.pk for task in in_order if task in included]
                for offset, task_id in enumerate(expected):
                    with self.subTest(tool=tool, query=query, offset=offset):
                        page = self.call(tool, **scope, **query, limit=1, offset=offset)
                        self.assertEqual(
                            [row["id"] for row in page["results"]], [task_id]
                        )
                        self.assertEqual(
                            page["next_offset"],
                            offset + 1 if offset + 1 < len(expected) else None,
                        )

    def test_search_and_updated_sort_before_pagination(self):
        for text in ("Pay rent", "Buy coffee", "Rent chairs", "Rent car"):
            Task.objects.create(list=self.board_list, created_by=self.user, text=text)
        matches = list(
            Task.objects.filter(
                list__board=self.board, text__icontains="rent"
            ).order_by("pk")
        )
        now = timezone.now()
        Task.objects.filter(list__board=self.board).update(updated_at=now)
        Task.objects.filter(pk=matches[0].pk).update(updated_at=now - timedelta(days=1))
        expected = [matches[1].pk, matches[2].pk, matches[0].pk]
        for tool, scope in (
            ("get_tasks", {"list_id": self.board_list.pk}),
            ("list_board_tasks", {"board_id": self.board.pk}),
        ):
            with self.subTest(tool=tool):
                args = {
                    **scope,
                    "search": "RENT",
                    "created_by": self.user.pk,
                    "sort": "updated_desc",
                    "limit": 2,
                }
                first = self.call(tool, **args, offset=0)
                self.assertEqual([row["id"] for row in first["results"]], expected[:2])
                self.assertEqual(first["next_offset"], 2)
                last = self.call(tool, **args, offset=first["next_offset"])
                self.assertEqual([row["id"] for row in last["results"]], expected[2:])
                self.assertIsNone(last["next_offset"])

    def test_validation_pagination_and_membership(self):
        for index in range(3):
            self.call(
                "add_task",
                list_id=self.board_list.pk,
                text=f"Task {index}",
                description="",
            )
        page = self.call("get_tasks", list_id=self.board_list.pk, limit=2, offset=0)
        self.assertEqual(page["next_offset"], 2)
        self.assertEqual(
            len(
                self.call("get_tasks", list_id=self.board_list.pk, limit=2, offset=2)[
                    "results"
                ]
            ),
            1,
        )
        before = Task.objects.count()
        with self.assertRaises(ValueError):
            self.call(
                "add_task", list_id=self.board_list.pk, text="x" * 256, description=""
            )
        self.assertEqual(Task.objects.count(), before)
        foreign = (
            Task.objects.filter(list__board__owner=self.other)
            .exclude(list__board=self.board)
            .first()
        )
        with self.assertRaises(PermissionDenied):
            self.call(
                "update_task",
                list_id=self.board_list.pk,
                task_id=foreign.pk,
                expected_updated_at=foreign.updated_at.isoformat(),
                text=None,
                description=None,
                status="Complete",
            )
