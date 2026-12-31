"""List lifecycle and board membership boundaries."""

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import TransactionTestCase
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from apps.notifications.models import Notification

from ..activity import TaskActivity
from ..models import Board, List, Task
from .helpers import ListApiFixtures

User = get_user_model()


class BoardAndListRevisionTests(ListApiFixtures, APITestCase):
    def setUp(self):
        super().setUp()
        self.client.force_authenticate(self.owner)
        self.other = APIClient()
        self.other.force_authenticate(self.collaborator)
        self.board_url = f"/api/boards/{self.board.pk}/"
        self.list_url = f"/api/lists/{self.list.pk}/"

    def effects(self):
        return Notification.objects.count(), TaskActivity.objects.count()

    def test_only_the_first_rename_succeeds_until_the_other_tab_reloads(self):
        for url in (self.board_url, self.list_url):
            # Board renames are owner-only. Both collaborators can rename lists.
            self.other.force_authenticate(
                self.owner if url == self.board_url else self.collaborator
            )
            before = self.client.get(url).data
            stamp = self.other.get(url).data["updated_at"]
            saved = self.other.patch(
                url, {"name": "Latest", "expected_updated_at": stamp}, format="json"
            )
            self.assertEqual(saved.status_code, 200, saved.data)
            effects = self.effects()
            stale = self.client.patch(
                url,
                {"name": "Draft", "expected_updated_at": before["updated_at"]},
                format="json",
            )
            self.assertEqual(stale.status_code, 409, stale.data)
            self.assertEqual(
                self.client.delete(
                    url, query_params={"expected_revision": before["revision"]}
                ).status_code,
                409,
            )
            self.assertEqual(self.effects(), effects)
            latest = self.client.get(url).data
            self.assertEqual(latest["name"], "Latest")
            retry = self.client.patch(
                url,
                {"name": "Draft", "expected_updated_at": latest["updated_at"]},
                format="json",
            )
            self.assertEqual(retry.status_code, 200, retry.data)

    def test_new_task_blocks_both_deletes_and_membership_replacement(self):
        board = self.client.get(self.board_url).data
        row = self.client.get(self.list_url).data
        created = self.other.post(
            "/api/tasks/", {"text": "New task", "list": self.list.pk}, format="json"
        )
        self.assertEqual(created.status_code, 201, created.data)
        effects = self.effects()
        for url, old in ((self.board_url, board), (self.list_url, row)):
            rejected = self.client.delete(
                url, query_params={"expected_revision": old["revision"]}
            )
            self.assertEqual(rejected.status_code, 409, rejected.data)
        stale = self.client.patch(
            self.list_url,
            {
                "tasks": [],
                "expected_updated_at": row["updated_at"],
                "expected_revision": row["revision"],
            },
            format="json",
        )
        self.assertEqual(stale.status_code, 400)
        self.assertEqual(self.effects(), effects)
        self.assertTrue(self.list.tasks.filter(pk=created.data["id"]).exists())
        # Child changes alone do not invalidate an unrelated rename.
        for url, old in ((self.board_url, board), (self.list_url, row)):
            renamed = self.client.patch(
                url,
                {"name": "Updated", "expected_updated_at": old["updated_at"]},
                format="json",
            )
            self.assertEqual(renamed.status_code, 200, renamed.data)
        for url in (self.list_url, self.board_url):
            current = self.client.get(url).data
            self.assertEqual(
                self.client.delete(
                    url, query_params={"expected_revision": current["revision"]}
                ).status_code,
                400 if url == self.list_url else 204,
            )
            self.assertEqual(
                Task.objects.filter(pk=created.data["id"]).exists(),
                url == self.list_url,
            )

    def test_collection_revisions_match_detail_and_include_hidden_content(self):
        self.list.hidden_by.add(self.owner)
        items = self.client.get("/api/boards/").data
        board = next(item for item in items if item["id"] == self.board.pk)
        self.assertEqual(
            board["revision"], self.client.get(self.board_url).data["revision"]
        )
        task = Task.objects.create(
            list=self.list, created_by=self.collaborator, text="Hidden"
        )
        updated = self.client.get(self.board_url).data
        self.assertNotEqual(updated["revision"], board["revision"])
        task.activity.create(
            kind="comment", actor_name="Owner", source="member", body="New comment"
        )
        self.assertNotEqual(
            self.client.get(self.board_url).data["revision"], updated["revision"]
        )
        rows = self.other.get("/api/lists/", {"board": self.board.pk}).data
        self.assertEqual(
            rows[0]["revision"], self.other.get(self.list_url).data["revision"]
        )

    def test_missing_or_ambiguous_preconditions_reject_without_side_effects(self):
        effects = self.effects()
        for url in (self.board_url, self.list_url):
            self.assertEqual(self.client.patch(url, {"name": "Draft"}).status_code, 400)
            revision = self.client.get(url).data["revision"]
            for params in (
                {},
                {"expected_revision": "bad"},
                {"expected_revision": [revision, revision]},
            ):
                self.assertEqual(
                    self.client.delete(url, query_params=params).status_code, 400
                )
        self.assertEqual(self.effects(), effects)

    def test_lost_access_takes_precedence_over_stale_data(self):
        before = self.other.get(self.list_url).data
        self.board.collaborators.remove(self.collaborator)
        self.list.name = "Private new name"
        self.list.save()
        effects = self.effects()
        for response in (
            self.other.patch(
                self.list_url,
                {"name": "Draft", "expected_updated_at": before["updated_at"]},
            ),
            self.other.delete(
                self.list_url, query_params={"expected_revision": before["revision"]}
            ),
        ):
            self.assertEqual(response.status_code, 404)
            self.assertNotIn("Private new name", str(response.data))
        self.assertEqual(self.effects(), effects)


class ListApiTests(ListApiFixtures, APITestCase):
    def test_create_list_as_collaborator(self):
        self.client.force_authenticate(user=self.collaborator)
        response = self.client.post(
            "/api/lists/",
            {
                "name": "Collaborator List",
                "description": "Collaborator Description",
                "board": self.board.id,
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            f"Expected 201 for collaborator list create, got {response.status_code}: {response.data}",
        )
        list = List.objects.get(id=response.data.get("id"))
        self.assertEqual(
            list.created_by,
            self.collaborator,
            f"Expected collaborator to be creator, got {list.created_by_id}",
        )

    def test_create_list_missing_name(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/lists/",
            {"description": "No Name Supplied", "board": self.board.id},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            f"Expected 400 when name is missing, got {response.status_code}: {response.data}",
        )
        self.assertEqual(
            response.data.get("name"),
            ["This field is required."],
            f"Unexpected error body when name is missing: {response.data}",
        )

    def test_create_list_missing_board(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/lists/",
            {"name": "Missing Board", "description": "No Board Supplied"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            f"Expected 400 when board is missing, got {response.status_code}: {response.data}",
        )
        self.assertEqual(
            response.data.get("board"),
            ["This field is required."],
            f"Unexpected error body when board is missing: {response.data}",
        )

    def test_create_list_requires_board_access(self):
        self.client.force_authenticate(user=self.outsider)
        response = self.client.post(
            "/api/lists/",
            {
                "name": "Bad List",
                "description": "No Access",
                "board": self.board.id,
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
            f"Expected 403 when creating list without access, got {response.status_code}: {response.data}",
        )
        self.assertEqual(
            response.data.get("detail"),
            "You cannot add lists to this board.",
            f"Unexpected error detail when access denied: {response.data}",
        )

    def test_list_lists_filters_by_board(self):
        other_board = Board.objects.create(
            name="Other Board",
            description="Other Board Description",
            created_by=self.owner,
        )
        List.objects.create(
            name="Other List",
            description="Other List Description",
            board=other_board,
            created_by=self.owner,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/lists/?board={self.board.id}")

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            f"Expected 200 for filtered list list, got {response.status_code}: {response.data}",
        )
        response_ids = {task["id"] for task in response.data}
        self.assertIn(
            self.list.id,
            response_ids,
            f"Expected list from board to be listed: {response.data}",
        )
        self.assertEqual(
            len(response_ids),
            1,
            f"Expected only one list in filtered response, got {response.data}",
        )

    def test_list_lists_filters_by_board_denied_for_outsider_board(self):
        other_board = Board.objects.create(
            name="Other Board",
            description="Other Board Description",
            created_by=self.outsider,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/lists/?board={other_board.id}")

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
            f"Expected 403 when filtering by board without access, got {response.status_code}: {response.data}",
        )

    def test_list_lists_filters_by_board_denied_for_task_only_collaborator(
        self,
    ):
        List.objects.create(
            name="Shared List",
            description="No task-level sharing remains",
            board=self.board,
            created_by=self.owner,
        )

        self.client.force_authenticate(user=self.list_only_collaborator)
        response = self.client.get(f"/api/lists/?board={self.board.id}")

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
            f"Expected 403 for non-member board filter, got {response.status_code}: {response.data}",
        )

    def test_retrieve_list_denied_for_outsider(self):
        self.client.force_authenticate(user=self.outsider)
        response = self.client.get(f"/api/lists/{self.list.id}/")

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
            f"Expected 404 for outsider list access, got {response.status_code}: {response.data}",
        )

    def test_update_list_denied_for_outsider(self):
        self.client.force_authenticate(user=self.outsider)
        response = self.client.patch(
            f"/api/lists/{self.list.id}/",
            {"name": "No Access"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
            f"Expected 404 when outsider updates list, got {response.status_code}: {response.data}",
        )

    def test_delete_list_denied_for_outsider(self):
        self.client.force_authenticate(user=self.outsider)
        response = self.client.delete(f"/api/lists/{self.list.id}/")

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
            f"Expected 404 when outsider deletes list, got {response.status_code}: {response.data}",
        )

    def test_list_cannot_add_tasks_from_other_board(self):
        other_board = Board.objects.create(
            name="Other Board",
            description="Other Board Description",
            created_by=self.owner,
        )
        other_task = Task.objects.create(
            text="Cross Board Task",
            description="Should not be attachable across boards",
            list=other_board.lists.create(name="Other", created_by=self.owner),
            created_by=self.owner,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/lists/{self.list.id}/",
            {"tasks": [other_task.id]},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            f"Expected 400 when attaching cross-board tasks, got {response.status_code}: {response.data}",
        )
        self.assertIn(
            "tasks",
            response.data,
            f"Expected 'tasks' validation error, got: {response.data}",
        )

    def test_list_cannot_change_board_after_create(self):
        other_board = Board.objects.create(
            name="Second Board",
            description="Second Board Description",
            created_by=self.owner,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/lists/{self.list.id}/",
            {"board": other_board.id},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            f"Expected 400 when changing list board, got {response.status_code}: {response.data}",
        )
        self.assertEqual(
            response.data.get("board"),
            ["Cannot change board of a list."],
            f"Unexpected error body when changing list board: {response.data}",
        )

        self.list.refresh_from_db()
        self.assertEqual(
            self.list.board_id,
            self.board.id,
            "List board unexpectedly changed.",
        )

    def test_board_collaborator_can_retrieve_owner_created_list_without_task_share(
        self,
    ):
        self.client.force_authenticate(user=self.collaborator)
        response = self.client.get(f"/api/lists/{self.list.id}/")

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            f"Expected board collaborator to retrieve owner-created list, got {response.status_code}: {response.data}",
        )
        self.assertEqual(response.data.get("id"), self.list.id)

    def test_owner_can_retrieve_collaborator_created_list_without_task_share(self):
        collaborator_list = List.objects.create(
            name="Collaborator Created List",
            description="Shared through board",
            board=self.board,
            created_by=self.collaborator,
        )

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/lists/{collaborator_list.id}/")

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            f"Expected board owner to retrieve collaborator-created list, got {response.status_code}: {response.data}",
        )
        self.assertEqual(response.data.get("id"), collaborator_list.id)

    def test_board_membership_does_not_leak_lists_from_other_boards(self):
        other_member = User.objects.create_user(
            username="other_member",
            email="other_member@example.com",
            password="other-member-password",
        )
        other_board = Board.objects.create(
            name="Other Shared Board",
            description="Separate sharing boundary",
            created_by=self.outsider,
        )
        other_board.collaborators.add(other_member)
        other_list = List.objects.create(
            name="Other Board List",
            description="Should not leak",
            board=other_board,
            created_by=self.outsider,
        )

        self.client.force_authenticate(user=self.collaborator)
        response = self.client.get(f"/api/lists/{other_list.id}/")

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
            f"Expected no access to another board's list, got {response.status_code}: {response.data}",
        )


class TaskPermissionMigrationTests(TransactionTestCase):
    def test_user_and_group_permissions_survive_upgrade_and_rollback(self):
        self.addCleanup(call_command, "migrate", interactive=False, verbosity=0)
        call_command("migrate", "notes", "0011", interactive=False, verbosity=0)

        user_model = get_user_model()
        (user,) = user_model.objects.bulk_create(
            [
                user_model(
                    username="permission-holder", email="permission-holder@example.test"
                )
            ]
        )
        legacy_group = Group.objects.create(name="Legacy List Task grants")
        current_group = Group.objects.create(name="Existing List Task grants")
        user.user_permissions.add(
            Permission.objects.get(
                content_type__app_label="notes", codename="change_note"
            )
        )
        legacy_group.permissions.add(
            Permission.objects.get(
                content_type__app_label="notes", codename="view_listnote"
            )
        )
        stale_type = ContentType.objects.create(app_label="notes", model="listtask")
        existing_permission = Permission.objects.create(
            content_type=stale_type, codename="view_listtask", name="Can view List Task"
        )
        current_group.permissions.add(existing_permission)

        def assert_grants(task, membership):
            self.assertTrue(
                user.user_permissions.filter(
                    content_type__app_label="notes",
                    content_type__model=task,
                    codename=f"change_{task}",
                ).exists()
            )
            permission = Permission.objects.get(
                content_type__app_label="notes",
                content_type__model=membership,
                codename=f"view_{membership}",
            )
            self.assertCountEqual(
                permission.group_set.values_list("pk", flat=True),
                [legacy_group.pk, current_group.pk],
            )

        with self.assertWarnsRegex(RuntimeWarning, "existing conflicting content type"):
            call_command("migrate", interactive=False, verbosity=0)
        assert_grants("task", "listtask")

        with self.assertWarnsRegex(RuntimeWarning, "existing conflicting content type"):
            call_command("migrate", "notes", "0011", interactive=False, verbosity=0)
        assert_grants("note", "listnote")
