from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase

from apps.settings.models import Settings


class AccountSettingsTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.first = user_model.objects.create_user(
            username="first", email="first@example.com"
        )
        cls.second = user_model.objects.create_user(
            username="second", email="second@example.com"
        )
        cls.url = reverse("account-settings")

    def test_anonymous_requests_require_authentication(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.assertEqual(
            self.client.patch(
                self.url, {"auto_hide_timing": "5m"}, format="json"
            ).status_code,
            401,
        )

    def test_timings_round_trip_for_only_the_signed_in_account(self):
        self.client.force_authenticate(self.first)
        defaults = {"auto_hide_timing": "off", "descriptive_task_modal": False}
        self.assertEqual(self.client.get(self.url).data, defaults)
        self.assertFalse(Settings.objects.filter(user=self.first).exists())
        enabled = self.client.patch(
            self.url, {"descriptive_task_modal": True}, format="json"
        )
        self.assertEqual(enabled.data, {**defaults, "descriptive_task_modal": True})
        for timing in ("immediate", "5m", "off", "24h"):
            with self.subTest(timing=timing):
                payload = {"auto_hide_timing": timing}
                saved = self.client.patch(self.url, payload, format="json")
                self.assertEqual(saved.status_code, 200)
                self.assertEqual(
                    saved.data, {**payload, "descriptive_task_modal": True}
                )
                self.assertEqual(self.client.get(self.url).data, saved.data)
        disabled = self.client.patch(
            self.url, {"descriptive_task_modal": False}, format="json"
        )
        self.assertEqual(disabled.data, {**defaults, "auto_hide_timing": "24h"})
        self.client.force_authenticate(self.second)
        self.assertEqual(self.client.get(self.url).data, defaults)

    def test_invalid_updates_preserve_existing_timing(self):
        self.client.force_authenticate(self.first)
        self.client.patch(self.url, {"auto_hide_timing": "5m"}, format="json")
        for payload in (
            {},
            {"auto_hide_timing": "3d"},
            {"auto_hide_timing": None},
            {"auto_hide_timing": "off", "descriptive_task_modal": "invalid"},
            {"descriptive_task_modal": None},
            {"auto_hide_timing": "24h", "unknown_preference": True},
        ):
            self.assertEqual(
                self.client.patch(self.url, payload, format="json").status_code, 400
            )
        self.assertEqual(Settings.objects.get(user=self.first).auto_hide_timing, "5m")
