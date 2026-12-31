from django.contrib import admin

from .models import Board, List, Task


def _summarize_users(users, limit: int = 3) -> str:
    users = list(users)
    if not users:
        return "-"

    shown = ", ".join(str(u) for u in users[:limit])
    remaining = len(users) - limit
    if remaining > 0:
        return f"{shown} (+{remaining} more)"
    return shown


@admin.register(Board)
class BoardAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "owner",
        "collaborators_display",
        "created_at",
        "updated_at",
    )
    list_filter = ("owner", "created_at", "updated_at")
    search_fields = (
        "name",
        "description",
        "owner__username",
        "owner__email",
        "collaborators__username",
        "collaborators__email",
    )
    autocomplete_fields = ("owner", "collaborators", "created_by")
    readonly_fields = ("created_at", "updated_at")
    fieldsets = (
        (None, {"fields": ("name", "description")}),
        ("Ownership", {"fields": ("owner", "collaborators")}),
        ("Metadata", {"fields": ("created_by", "created_at", "updated_at")}),
    )

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .select_related("owner", "created_by")
            .prefetch_related("collaborators")
        )

    @admin.display(description="Collaborators")
    def collaborators_display(self, obj):
        return _summarize_users(obj.collaborators.all())

    def save_related(self, request, form, formsets, change):
        if {"owner", "created_by", "collaborators"}.intersection(form.changed_data):
            form.instance.clear_ineligible_assignments(
                actor=request.user,
                collaborator_ids=form.cleaned_data["collaborators"].values_list(
                    "pk", flat=True
                ),
            )
        super().save_related(request, form, formsets, change)


@admin.register(List)
class ListAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "board",
        "created_by",
        "created_at",
        "updated_at",
    )
    list_filter = ("board", "created_by", "created_at", "updated_at")
    search_fields = (
        "name",
        "description",
        "board__name",
        "created_by__username",
        "created_by__email",
    )
    autocomplete_fields = ("board", "created_by")
    readonly_fields = ("created_at", "updated_at")
    fieldsets = (
        (None, {"fields": ("name", "description")}),
        ("Scope", {"fields": ("board",)}),
        ("Metadata", {"fields": ("created_by", "created_at", "updated_at")}),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("board", "created_by")

    def get_readonly_fields(self, request, obj=None):
        return (*self.readonly_fields, "board") if obj else self.readonly_fields

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and (
            obj is None or not obj.tasks.exists()
        )

    actions = None


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = (
        "text",
        "status",
        "list",
        "board",
        "created_by",
        "created_at",
        "updated_at",
    )
    list_filter = ("status", "list__board", "created_by", "created_at", "updated_at")
    search_fields = (
        "text",
        "description",
        "list__board__name",
        "created_by__username",
        "created_by__email",
        "list__name",
    )
    autocomplete_fields = ("list", "created_by")
    readonly_fields = (
        "created_at",
        "updated_at",
        "updated_by",
        "completed_at",
        "completed_by",
    )
    fieldsets = (
        (
            None,
            {
                "fields": (
                    "text",
                    "description",
                    "assignee",
                    "priority",
                    "status",
                    "due_date",
                )
            },
        ),
        ("Scope", {"fields": ("list",)}),
        (
            "Metadata",
            {
                "fields": (
                    "created_by",
                    "created_at",
                    "updated_by",
                    "updated_at",
                    "completed_at",
                    "completed_by",
                )
            },
        ),
    )

    def save_model(self, request, obj, form, change):
        obj.save(actor=request.user)

    def get_readonly_fields(self, request, obj=None):
        return (*self.readonly_fields, "list") if obj else self.readonly_fields

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("list__board", "created_by")
