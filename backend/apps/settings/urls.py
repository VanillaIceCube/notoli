from django.urls import path

from .views import SettingsView, VisibilityView

urlpatterns = [
    path("settings/", SettingsView.as_view(), name="account-settings"),
    path("settings/visibility/", VisibilityView.as_view(), name="account-visibility"),
]
