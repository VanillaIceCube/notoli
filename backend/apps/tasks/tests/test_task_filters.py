from datetime import UTC, datetime

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from ..models import Board, Task, TaskStatus


class TaskListingFilterTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        user = get_user_model()
        cls.owner = user.objects.create_user("owner", email="owner@example.com")
        cls.member = user.objects.create_user("member", email="member@example.com")
        cls.board = Board.objects.create(name="Shared", created_by=cls.owner)
        cls.board.collaborators.add(cls.member)
        private_board = Board.objects.create(name="Private", created_by=cls.member)
        shared = cls.board.lists.create(name="Work", created_by=cls.owner)
        cls.first = Task.objects.create(
            list=shared,
            created_by=cls.owner,
            text="Get oat milk",
            status=TaskStatus.COMPLETE,
        )
        cls.second = Task.objects.create(
            list=shared,
            created_by=cls.member,
            text="Groceries",
            description="MILK (CAFÉ)",
        )
        Task.objects.create(
            list=private_board.lists.create(name="My tasks", created_by=cls.member),
            created_by=cls.member,
            text="Milk",
        )
        Task.objects.filter(pk=cls.first.pk).update(
            created_at=datetime(2026, 10, 1, tzinfo=UTC),
            completed_at=datetime(2026, 11, 1, tzinfo=UTC),
            updated_at=datetime(2026, 12, 1, tzinfo=UTC),
        )
        Task.objects.filter(pk=cls.second.pk).update(
            created_at=datetime(2026, 11, 1, tzinfo=UTC),
            updated_at=datetime(2026, 11, 30, tzinfo=UTC),
        )

    def setUp(self):
        self.client.force_authenticate(self.owner)

    def test_creator_search_and_sort_preserve_access(self):
        for filters, expected in (
            ({"sort": "updated_asc"}, [self.second.pk, self.first.pk]),
            ({"sort": "updated_desc"}, [self.first.pk, self.second.pk]),
            ({"created_by": "me"}, [self.first.pk]),
            ({"created_by": self.member.pk}, [self.second.pk]),
            ({"search": "(café)"}, [self.second.pk]),
            ({"search": ".*"}, []),
            ({"created_by": self.member.pk, "status": "closed"}, []),
        ):
            with self.subTest(filters=filters):
                response = self.client.get(
                    "/api/tasks/", {"status": "all", "search": "mIlK", **filters}
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual([row["id"] for row in response.data], expected)

    def test_independent_half_open_date_bounds_and_combined_filters(self):
        for filters, expected in (
            ({"created_before": "2026-11-01"}, [self.first.pk]),
            ({"created_from": "2026-11-01"}, [self.second.pk]),
            ({"updated_before": "2026-12-01"}, [self.second.pk]),
            ({"updated_from": "2026-11-30T16:00:00-08:00"}, [self.first.pk]),
            ({"completed_before": "2026-11-01"}, []),
            ({"completed_from": "2026-11-01"}, [self.first.pk]),
            (
                {
                    "search": "milk",
                    "created_by": "me",
                    "created_before": "2026-11-01",
                    "completed_from": "2026-11-01",
                    "completed_before": "2026-12-01",
                    "updated_from": "2026-12-01",
                },
                [self.first.pk],
            ),
        ):
            with self.subTest(filters=filters):
                response = self.client.get(
                    "/api/tasks/", {"board": self.board.pk, "status": "all", **filters}
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual([row["id"] for row in response.data], expected)

    def test_invalid_arguments_name_the_field(self):
        for filters, field in (
            ({"created_by": "somebody"}, "created_by"),
            ({"created_by": "0"}, "created_by"),
            ({"sort": "text"}, "sort"),
            ({"sort": "due_asc"}, "sort"),
            ({"search": "x" * 256}, "search"),
            ({"updated_from": "2026-11-01T12:00:00"}, "updated_from"),
            ({"created_before": "2026-02-31"}, "created_before"),
            (
                {"completed_from": "2026-11-02", "completed_before": "2026-11-01"},
                "completed_before",
            ),
        ):
            with self.subTest(filters=filters):
                response = self.client.get("/api/tasks/", filters)
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.data)
