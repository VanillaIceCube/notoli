from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.tasks.models import Board, List


class VisibilityTests(APITestCase):
    def test_private_preferences_survive_board_restore_and_reorder(self):
        owner, member, outsider = [
            get_user_model().objects.create_user(name, email=f"{name}@example.test")
            for name in ("visibility-owner", "visibility-member", "visibility-outsider")
        ]
        board = Board.objects.create(name="Shared", owner=owner, created_by=owner)
        board.collaborators.add(member)
        first, middle, last = [
            List.objects.create(board=board, created_by=owner, name=str(i), position=i)
            for i in range(3)
        ]
        settings = "/api/settings/visibility/"
        lists = f"/api/lists/?board={board.pk}"
        payload = {"kind": "list", "item_id": middle.pk, "visible": False}
        self.assertEqual(self.client.get(settings).status_code, 401)
        self.client.force_authenticate(outsider)
        self.assertIn(
            self.client.patch(settings, payload, format="json").status_code, (403, 404)
        )
        self.client.force_authenticate(member)
        self.assertEqual(
            self.client.patch(settings, payload, format="json").status_code, 200
        )
        ordered = self.client.patch(
            "/api/lists/reorder/",
            {"board": board.pk, "ordered_ids": [last.pk, first.pk]},
            format="json",
        )
        self.assertEqual(ordered.status_code, 200)
        self.assertEqual([row["id"] for row in ordered.data], [last.pk, first.pk])
        board_choice = {"kind": "board", "item_id": board.pk, "visible": False}
        self.client.patch(settings, board_choice, format="json")
        self.assertFalse(self.client.get(lists).data)
        self.assertNotIn(
            board.pk, [b["id"] for b in self.client.get("/api/boards/").data]
        )
        self.client.patch(settings, {**board_choice, "visible": True}, format="json")
        self.assertEqual(
            [row["id"] for row in self.client.get(lists).data], [last.pk, first.pk]
        )
        self.client.force_authenticate(owner)
        rows = self.client.get(lists).data
        self.assertEqual([row["id"] for row in rows], [last.pk, middle.pk, first.pk])
        self.assertNotIn("hidden_by", rows[0])
        self.assertNotIn("hidden_by", self.client.get(f"/api/boards/{board.pk}/").data)
        board.collaborators.remove(member)
        self.client.force_authenticate(member)
        self.assertNotIn(
            board.pk, [b["id"] for b in self.client.get(settings).data["boards"]]
        )
