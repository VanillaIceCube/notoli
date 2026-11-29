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
        self.assertEqual(self.client.get(self.url).data, {"auto_hide_timing": "off"})
        self.assertFalse(Settings.objects.filter(user=self.first).exists())
        for timing in ("immediate", "5m", "off", "24h"):
            with self.subTest(timing=timing):
                payload = {"auto_hide_timing": timing}
                saved = self.client.patch(self.url, payload, format="json")
                self.assertEqual(saved.status_code, 200)
                self.assertEqual(saved.data, payload)
                self.assertEqual(self.client.get(self.url).data, payload)
        self.client.force_authenticate(self.second)
        self.assertEqual(self.client.get(self.url).data, {"auto_hide_timing": "off"})

    def test_invalid_updates_preserve_existing_timing(self):
        self.client.force_authenticate(self.first)
        self.client.patch(self.url, {"auto_hide_timing": "5m"}, format="json")
        for payload in (
            {},
            {"auto_hide_timing": "3d"},
            {"auto_hide_timing": None},
            {"auto_hide_timing": "24h", "unknown_preference": True},
        ):
            self.assertEqual(
                self.client.patch(self.url, payload, format="json").status_code, 400
            )
        self.assertEqual(Settings.objects.get(user=self.first).auto_hide_timing, "5m")
