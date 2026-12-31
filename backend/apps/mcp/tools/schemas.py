from typing import Literal

from pydantic import BaseModel, JsonValue
from typing_extensions import NotRequired, TypedDict

from apps.settings.models import Settings
from apps.tasks.models import TaskPriority, TaskStatus


class ResultMetadata(TypedDict, total=False):
    truncated: bool
    detail: str
    applied: bool
    request_id: str
    execution_status: Literal["completed"]
    replayed: bool


class AccountSettings(ResultMetadata):
    auto_hide_timing: Settings.AutoHideTiming
    descriptive_task_modal: NotRequired[bool]
    activity_default_filter: NotRequired[Settings.ActivityFilter]
    compact_actions: NotRequired[bool]
    group_field_changes: NotRequired[bool]


class VisibilityItem(ResultMetadata):
    id: int
    name: str
    board_id: int
    visible: bool


class VisibilityPage(ResultMetadata):
    results: list[VisibilityItem]
    next_offset: int | None


class BoardSummary(ResultMetadata):
    updated_at: str
    id: int
    name: str
    description: str


class ListSummary(BoardSummary):
    board_id: int


class Task(ResultMetadata):
    id: int
    list_id: int
    board_id: int
    text: str
    description: str
    due_date: NotRequired[str | None]
    priority: TaskPriority
    assignee: NotRequired[int | None]
    assignee_name: NotRequired[str | None]
    created_by: NotRequired[int]
    created_by_name: NotRequired[str]
    created_at: NotRequired[str]
    updated_by: NotRequired[int | None]
    updated_by_name: NotRequired[str | None]
    completed_by: NotRequired[int | None]
    completed_by_name: NotRequired[str | None]
    completed_at: NotRequired[str | None]
    status: TaskStatus
    updated_at: str
    url: str


class TaskDetail(Task):
    board_name: str
    list_name: str


class TaskActivity(ResultMetadata):
    id: int
    kind: Literal["created", "change", "comment"]
    actor: int | None
    actor_name: str
    source: str
    created_at: str
    changes: dict[str, JsonValue]
    body: str


class TaskComment(TaskActivity):
    board_id: int
    task_id: int


class TaskActivityPage(ResultMetadata):
    results: list[TaskActivity]
    next_offset: int | None


class BoardPage(ResultMetadata):
    results: list[BoardSummary]
    next_offset: int | None


class ListPage(ResultMetadata):
    results: list[ListSummary]
    next_offset: int | None


class TaskPage(ResultMetadata):
    results: list[Task]
    next_offset: int | None


class UserSummary(ResultMetadata):
    id: int
    username: str
    email: str
    display_name: str


class BoardCollaboratorPage(ResultMetadata):
    board_id: int
    board_name: str
    sharing_level: Literal["board"]
    can_manage_collaborators: bool
    owner: UserSummary
    results: list[UserSummary]
    next_offset: int | None


class BoardSharingChange(ResultMetadata):
    board_id: int
    board_name: str
    sharing_level: Literal["board"]
    action: Literal["added", "removed"]


class MutationResult(ResultMetadata):
    id: int
    action: str


class OrderResult(ResultMetadata):
    id: int
    ordered_ids: list[int]


class CountResult(ResultMetadata):
    count: int


class NotificationSummary(ResultMetadata):
    id: int
    event_type: str
    title: str
    message: str
    is_read: bool
    created_at: str
    read_at: str | None
    board_id: int | None
    board_name: str
    list_id: int | None
    task_id: int | None
    target_path: str


class NotificationPage(ResultMetadata):
    results: list[NotificationSummary]
    next_offset: int | None


class ExecutionResult(TypedDict):
    request_id: str
    action: str
    status: Literal[
        "prepared",
        "approved",
        "cancelled",
        "expired",
        "completed",
        "in_progress",
        "uncertain",
    ]
    applied: bool | None
    replayed: bool
    result: dict[str, JsonValue]


class FeedbackBoard(BaseModel):
    repository: str | None
    board_url: str | None


class PostedFeedback(BaseModel):
    issue_number: int
    issue_url: str
