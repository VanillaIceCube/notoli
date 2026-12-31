"""Actor-scoped board, list and task operations shared by REST and MCP.

Callers validate transport fields with serializers. These services recheck live
board access and own mutations, memberships, ordering and activity events.
"""

import hashlib
import json
import logging
import re
from datetime import UTC, datetime, timedelta

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as ModelValidationError
from django.db import connection, transaction
from django.db.models import (
    Exists,
    F,
    Max,
    OuterRef,
    Prefetch,
    Q,
    prefetch_related_objects,
)
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import (
    APIException,
    NotFound,
    PermissionDenied,
    ValidationError,
)

from apps.notifications.models import Notification
from apps.notifications.services import (
    board_path,
    display_name,
    first_task_list,
    list_path,
    notify_board_members,
)

from . import activity
from .models import Board, List, ListTask, Task, TaskStatus

User = get_user_model()
logger = logging.getLogger(__name__)
POSITION_BATCH_SIZE = 250


class SharingChangeError(APIException):
    """An expected sharing rejection with the existing API error payload."""

    def __init__(self, message, status_code):
        self.status_code = status_code
        super().__init__({"error": message})


def _require_actor(actor):
    if not getattr(actor, "is_authenticated", False) or not getattr(
        actor, "is_active", False
    ):
        raise PermissionDenied("An active authenticated account is required.")


def _locked_board(actor, board_id):
    _require_actor(actor)
    board = get_object_or_404(Board.objects.select_for_update(), pk=board_id)
    require_board_access(actor, board.pk)
    return board


def _locked_instance(actor, instance, model):
    current = get_object_or_404(model, pk=instance.pk)
    _locked_board(actor, current.board_id)
    return get_object_or_404(
        model.objects.select_for_update(), pk=current.pk, board_id=current.board_id
    )


def boards_for(actor):
    _require_actor(actor)
    return Board.objects.accessible_to(actor)


def require_board_access(actor, board_id):
    try:
        board_id = int(board_id)
    except (TypeError, ValueError):
        raise NotFound("Board not found.")
    if not Board.objects.filter(pk=board_id).exists():
        raise NotFound("Board not found.")
    if not boards_for(actor).filter(pk=board_id).exists():
        raise PermissionDenied("You do not have access to this board.")


def lists_for(actor, *, board_id=None):
    board_lists = List.objects.filter(board__in=boards_for(actor))
    if board_id:
        require_board_access(actor, board_id)
        board_lists = board_lists.filter(board_id=board_id)
    return board_lists.distinct().order_by("position", "created_at", "id")


def visible_boards(actor):
    return boards_for(actor).exclude(hidden_by=actor)


def visible_lists(actor, *, board_id=None):
    return (
        lists_for(actor, board_id=board_id)
        .exclude(hidden_by=actor)
        .exclude(board__hidden_by=actor)
    )


def visibility_rows(actor, kind, *, board_id=None):
    if kind == "board":
        rows = boards_for(actor).order_by("pk").annotate(board_id=F("pk"))
        hidden = Board.hidden_by.through.objects.filter(
            board_id=OuterRef("pk"), user=actor
        )
    else:
        rows = lists_for(actor, board_id=board_id)
        hidden = List.hidden_by.through.objects.filter(
            list_id=OuterRef("pk"), user=actor
        )
    return rows.annotate(visible=~Exists(hidden)).values(
        "id", "name", "board_id", "visible"
    )


@transaction.atomic
def set_visibility(actor, kind, item_id, visible):
    if kind == "board":
        item = _locked_board(actor, item_id)
        board_id = item.pk
    elif kind == "list":
        item = _locked_instance(
            actor, get_object_or_404(lists_for(actor), pk=item_id), List
        )
        board_id = item.board_id
    else:
        raise ValidationError({"kind": "Choose board or list."})
    if type(visible) is not bool:
        raise ValidationError({"visible": "Expected a boolean."})
    if visible:
        item.hidden_by.remove(actor)
    else:
        item.hidden_by.add(actor)
    return {"id": item.pk, "name": item.name, "board_id": board_id, "visible": visible}


def tasks_for(actor, *, board_id=None, list_id=None):
    tasks = Task.objects.filter(board__in=boards_for(actor)).select_related(
        "assignee", "created_by", "updated_by", "completed_by"
    )
    if board_id:
        require_board_access(actor, board_id)
        tasks = tasks.filter(board_id=board_id)
    if list_id:
        return (
            tasks.filter(list_memberships__list_id=list_id)
            .distinct()
            .order_by("list_memberships__position", "list_memberships__id", "id")
        )
    return tasks.distinct()


class TaskFilterError(ValidationError):
    def __init__(self, field, message):
        self.guidance = f"{field}: {message}"
        super().__init__({field: message})


def _date_bound(params, key):
    value = params.get(key)
    if value is None:
        return None
    try:
        instant = datetime.fromisoformat(value)
        if instant.tzinfo is not None:
            return instant.astimezone(UTC)
    except (ValueError, OverflowError) as error:
        raise TaskFilterError(
            key, "Use YYYY-MM-DD or an ISO timestamp with a time zone."
        ) from error

    if value == instant.date().isoformat():
        return instant.replace(tzinfo=UTC)
    raise TaskFilterError(key, "Use YYYY-MM-DD or include a time zone.")


def filter_task_listing(tasks, actor, params):
    status = params.get("status", "open_or_recent")
    if status == "open_or_recent":
        cutoff = timezone.now() - timedelta(hours=24)
        tasks = tasks.filter(
            ~Q(status__in=Task.CLOSED_STATUSES) | Q(updated_at__gte=cutoff)
        )
    elif status == "open":
        tasks = tasks.exclude(status__in=Task.CLOSED_STATUSES)
    elif status == "closed":
        tasks = tasks.filter(status__in=Task.CLOSED_STATUSES)
    elif status != "all":
        raise TaskFilterError("status", "Choose open_or_recent, open, closed, or all.")

    search = params.get("search")
    if search:
        if len(search) > 255:
            raise TaskFilterError("search", "Use at most 255 characters.")
        # SQLite LIKE only folds ASCII. Use a literal pattern for Unicode case matching.
        pattern = re.escape(search)
        tasks = tasks.filter(Q(text__iregex=pattern) | Q(description__iregex=pattern))

    creator = params.get("created_by")
    if creator is not None:
        if creator == "me":
            creator = actor.pk
        else:
            raw_id = str(creator)
            if not re.fullmatch(r"[0-9]{1,19}", raw_id) or not 0 < int(raw_id) < 2**63:
                raise TaskFilterError("created_by", "Use me or a positive user ID.")
            creator = int(raw_id)
        tasks = tasks.filter(created_by_id=creator)

    for field in ("created", "updated", "completed"):
        start = _date_bound(params, f"{field}_from")
        end = _date_bound(params, f"{field}_before")
        if start is not None and end is not None and start >= end:
            raise TaskFilterError(
                f"{field}_before", f"Must be later than {field}_from."
            )
        if start is not None:
            tasks = tasks.filter(**{f"{field}_at__gte": start})
        if end is not None:
            tasks = tasks.filter(**{f"{field}_at__lt": end})

    sort = params.get("sort")
    if sort is None:
        return tasks
    if sort == "updated_asc":
        return tasks.order_by("updated_at", "pk")
    if sort == "updated_desc":
        return tasks.order_by("-updated_at", "pk")
    raise TaskFilterError("sort", "Choose updated_asc or updated_desc.")


def require_owner(actor, board, message="Only the board owner can manage access."):
    if board.owner_id != actor.id:
        raise PermissionDenied(message)


def _notify_board_activity(board, actor, event_type, title, message, **context):
    """Roll back failed activity notifications independently of the edit."""
    try:
        with transaction.atomic():
            notify_board_members(board, actor, event_type, title, message, **context)
    except Exception:
        logger.error(
            "Could not save %s activity notification for board_id=%s",
            event_type,
            board.pk,
        )


def _replace_list_tasks(board_list, tasks, actor, source):
    before = set(board_list.tasks.values_list("pk", flat=True))
    ListTask.objects.filter(list=board_list).delete()
    ListTask.objects.bulk_create(
        [
            ListTask(list=board_list, task=task, position=position)
            for position, task in enumerate(tasks)
        ]
    )
    activity.record_list_changes(
        board_list, before, {task.pk for task in tasks}, actor, source
    )


def _add_task_to_list(board_list, task):
    max_position = ListTask.objects.filter(list=board_list).aggregate(Max("position"))[
        "position__max"
    ]
    _, added = ListTask.objects.get_or_create(
        list=board_list,
        task=task,
        defaults={"position": (max_position if max_position is not None else -1) + 1},
    )
    return added


def validate_list_data(data, board_list=None):
    if (
        board_list is not None
        and "board" in data
        and data["board"].pk != board_list.board_id
    ):
        raise ValidationError({"board": ["Cannot change board of a list."]})
    board = data.get("board") or getattr(board_list, "board", None)
    tasks = data.get("tasks")
    if tasks is not None and len(tasks) > 1000:
        raise ValidationError({"tasks": ["Use at most 1000 ids."]})
    if tasks is not None and len({task.pk for task in tasks}) != len(tasks):
        raise ValidationError({"tasks": ["Duplicate ids are not allowed."]})
    if board is not None and tasks is not None:
        if any(task.board_id != board.pk for task in tasks):
            raise ValidationError(
                {"tasks": ["All tasks must belong to the same board as the list."]}
            )


def validate_task_data(actor, data, task=None):
    board_list = data.get("list")
    requested_board = data.get("board")
    task_board = getattr(task, "board", None)
    if board_list is not None and actor is not None:
        if not lists_for(actor).filter(pk=board_list.pk).exists():
            raise PermissionDenied("You cannot add tasks to this list.")
    if task is not None and "board" in data and data["board"].pk != task.board_id:
        raise ValidationError({"board": ["Cannot change board of an existing task."]})
    board = task_board if task is not None else requested_board
    if board_list is None and requested_board is None and task_board is None:
        raise ValidationError(
            {"list": ["This field is required when board is not provided."]}
        )
    if board_list is not None and board is not None and board_list.board_id != board.pk:
        raise ValidationError({"list": ["List must be in the same board as the task."]})


@transaction.atomic
def add_collaborator(actor, board_id, identifier):
    board = _locked_board(actor, board_id)
    require_owner(actor, board)
    user = find_collaborator(identifier)
    if user is None:
        raise SharingChangeError("No user found for that username or email.", 404)
    if user.id == board.owner_id:
        raise SharingChangeError("The board owner already has access.", 400)
    if board.collaborators.filter(pk=user.pk).exists():
        raise SharingChangeError("That user is already a collaborator.", 400)
    board.collaborators.add(user)
    Notification.objects.create(
        recipient=user,
        actor=actor,
        board=board,
        board_name=board.name,
        event_type=Notification.EVENT_COLLABORATOR_ADDED,
        title=f"You were added to {board.name}",
        message=f"{display_name(actor)} added you as a collaborator.",
        target_path=board_path(board),
    )
    notify_board_members(
        board,
        actor,
        Notification.EVENT_COLLABORATOR_ADDED,
        f"Collaborator added to {board.name}",
        f'{display_name(actor)} added {display_name(user)} to "{board.name}".',
        exclude_user_ids={user.id},
        target_path=board_path(board),
    )
    return board


@transaction.atomic
def remove_collaborator(actor, board_id, user_id):
    board = _locked_board(actor, board_id)
    require_owner(actor, board)
    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        raise SharingChangeError("Invalid collaborator.", 400)
    if user_id == board.owner_id:
        raise SharingChangeError("The board owner cannot be removed.", 400)
    if not board.collaborators.filter(pk=user_id).exists():
        raise SharingChangeError("That user is not a collaborator.", 404)
    removed_user = User.objects.get(pk=user_id)
    board.clear_ineligible_assignments(
        [user_id],
        actor=actor,
        collaborator_ids=board.collaborators.exclude(pk=user_id).values_list(
            "pk", flat=True
        ),
    )
    board.collaborators.remove(user_id)
    Notification.objects.create(
        recipient=removed_user,
        actor=actor,
        board=board,
        board_name=board.name,
        event_type=Notification.EVENT_COLLABORATOR_REMOVED,
        title=f"You were removed from {board.name}",
        message=f"{display_name(actor)} removed you from this board.",
        target_path=board_path(board),
    )
    notify_board_members(
        board,
        actor,
        Notification.EVENT_COLLABORATOR_REMOVED,
        f"Collaborator removed from {board.name}",
        f'{display_name(actor)} removed {display_name(removed_user)} from "{board.name}".',
        target_path=board_path(board),
    )
    return board


def find_collaborator(identifier):
    identifier = identifier.strip() if isinstance(identifier, str) else ""
    if not identifier:
        return None
    # An exact value can match one account's username and another's email,
    # or case variants of usernames. Never choose a recipient by row order.
    matches = list(
        User.objects.filter(
            Q(username__iexact=identifier) | Q(email__iexact=identifier)
        )[:2]
    )
    if len(matches) > 1:
        raise ValidationError(
            {
                "error": "That username or email matches multiple accounts. Use an unambiguous username or email."
            }
        )
    return matches[0] if matches else None


DEFAULT_PERSONAL_BOARD_CONTENT = [
    (
        "Grocery List",
        [
            "Large Tortillas",
            "Carne Asada",
            "Fries",
            "Shredded Mexican Cheese",
            "Sour Cream",
            "Guac",
        ],
    ),
    (
        "Chores List",
        [
            "Sweep up the beach sand somehow still in the house",
            "Wipe down the entire condo, shouldn't take long",
            "Throw away the cold brew collection from every coffee shop nearby",
        ],
    ),
    (
        "Todo List",
        [
            "Volleyball",
            "Build Furniture",
            "Oceanside Hike",
            "Date Night with the wifey :)",
            "More Volleyball",
        ],
    ),
]


def _capitalize_first(value):
    if not value:
        return value
    return value[0].upper() + value[1:]


def _default_board_base_name(user):
    username = (user.get_username() or "").strip()
    fallback = (user.email or "").split("@", 1)[0].strip()
    if username and username != fallback:
        return username
    return _capitalize_first(fallback or username) or "My"


def seed_default_personal_board(board, user):
    database = board._state.db
    for list_position, (list_name, task_titles) in enumerate(
        DEFAULT_PERSONAL_BOARD_CONTENT
    ):
        board_list, _ = List.objects.using(database).get_or_create(
            board=board,
            name=list_name,
            defaults={
                "created_by": user,
                "position": list_position,
            },
        )

        for task_position, task_title in enumerate(task_titles):
            task, _ = Task.objects.using(database).get_or_create(
                board=board,
                text=task_title,
                defaults={"created_by": user},
            )
            ListTask.objects.using(database).get_or_create(
                list=board_list,
                task=task,
                defaults={"position": task_position},
            )


def create_starter_board(user):
    """Create the personal board within account setup and return it."""
    boards = Board.objects.using(user._state.db)
    board = boards.filter(owner=user).order_by("id").first()
    if board is None:
        board = boards.create(
            name=f"{_default_board_base_name(user)}'s Board",
            owner=user,
            created_by=user,
        )
        seed_default_personal_board(board, user)
    return board


@transaction.atomic
def create_board(actor, data):
    _require_actor(actor)
    fields = {**data, "owner": actor, "created_by": actor}
    collaborators = fields.pop("collaborators", None)
    board = Board.objects.create(**fields)
    if collaborators is not None:
        board.collaborators.set(collaborators)
    return board


class RecordChanged(APIException):
    status_code = 409

    def __init__(self, record):
        kind = record._meta.model_name
        super().__init__(
            f"This {kind} changed. Review the current {kind} before trying again.",
            code=f"{kind}_changed",
        )


def _lock_writer(instance):
    if connection.vendor == "sqlite":
        # SQLite ignores SELECT FOR UPDATE. Obtain the writer lock before reading
        # so two simultaneous writes cannot both start as readers.
        type(instance).objects.filter(pk=instance.pk).update(updated_at=F("updated_at"))


def _check_updated_at(record, expected_updated_at):
    if not isinstance(expected_updated_at, datetime):
        try:
            expected_updated_at = datetime.fromisoformat(expected_updated_at)
        except (TypeError, ValueError):
            raise ValidationError(
                {
                    "expected_updated_at": f"Supply the {record._meta.model_name}'s updated_at timestamp."
                }
            ) from None
    if timezone.is_naive(expected_updated_at):
        raise ValidationError({"expected_updated_at": "Include the time zone."})
    if record.updated_at != expected_updated_at:
        raise RecordChanged(record)


def board_impact():
    # Fetch only the child identifiers and versions, including hidden lists and unlisted tasks.
    return (
        "collaborators",
        Prefetch(
            "lists",
            queryset=List.objects.only("board_id", "updated_at").prefetch_related(
                "task_memberships"
            ),
        ),
        Prefetch(
            "tasks",
            queryset=Task.objects.only("board_id", "updated_at").annotate(
                last_activity=Max("activity__id")
            ),
            to_attr="removal_tasks",
        ),
    )


def removal_revision(record):
    """A rename needs only updated_at. Removal also affects rows that don't touch it."""

    def list_state(row):
        return (
            row.pk,
            row.updated_at,
            sorted(
                (link.pk, link.task_id, link.position)
                for link in row.task_memberships.all()
            ),
        )

    if isinstance(record, Board):
        prefetch_related_objects([record], *board_impact())
        state = (
            record.pk,
            record.updated_at,
            record.owner_id,
            sorted(user.pk for user in record.collaborators.all()),
            sorted(list_state(row) for row in record.lists.all()),
            sorted(
                (task.pk, task.updated_at, task.last_activity)
                for task in record.removal_tasks
            ),
        )
    else:
        state = list_state(record)
    return hashlib.sha256(json.dumps(state, default=str).encode()).hexdigest()


def _check_revision(record, expected_revision):
    if not isinstance(expected_revision, str) or not re.fullmatch(
        r"[0-9a-f]{64}", expected_revision
    ):
        raise ValidationError({"expected_revision": "Supply the current revision."})
    if removal_revision(record) != expected_revision:
        raise RecordChanged(record)


@transaction.atomic
def update_board(actor, data, instance, *, expected_updated_at, expected_revision=None):
    _lock_writer(instance)
    board = _locked_board(actor, instance.pk)
    require_owner(actor, board, "Only the board owner can update this board.")
    _check_updated_at(board, expected_updated_at)
    if "collaborators" in data:
        _check_revision(board, expected_revision)
    previous_name = board.name

    fields = dict(data)
    collaborators = fields.pop("collaborators", None)
    for field, value in fields.items():
        setattr(board, field, value)
    board.save()
    if collaborators is not None:
        board.clear_ineligible_assignments(
            actor=actor, collaborator_ids=[user.pk for user in collaborators]
        )
        board.collaborators.set(collaborators)
    elif "owner" in fields or "created_by" in fields:
        board.clear_ineligible_assignments(actor=actor)

    if board.name != previous_name:
        _notify_board_activity(
            board,
            actor,
            Notification.EVENT_BOARD_UPDATED,
            f"Board renamed: {board.name}",
            f'{display_name(actor)} renamed "{previous_name}" to "{board.name}".',
        )
    return Board.objects.get(pk=board.pk) if collaborators is not None else board


@transaction.atomic
def delete_board(actor, instance, *, expected_revision):
    _lock_writer(instance)
    board = _locked_board(actor, instance.pk)
    require_owner(actor, board, "Only the board owner can delete this board.")
    _check_revision(board, expected_revision)
    _notify_board_activity(
        board,
        actor,
        Notification.EVENT_BOARD_DELETED,
        f"Board deleted: {board.name}",
        f'{display_name(actor)} deleted the shared board "{board.name}".',
    )
    board.delete()


@transaction.atomic
def create_list(actor, data, *, source="member"):
    _require_actor(actor)
    validate_list_data(data)
    board = get_object_or_404(Board.objects.select_for_update(), pk=data["board"].pk)

    # Ensure user access to specified board
    if not Board.objects.accessible_to(actor).filter(pk=board.pk).exists():
        raise PermissionDenied("You cannot add lists to this board.")

    max_position = List.objects.filter(board=board).aggregate(Max("position"))[
        "position__max"
    ]
    next_position = (max_position if max_position is not None else -1) + 1

    fields = {**data, "created_by": actor, "board": board, "position": next_position}
    tasks = fields.pop("tasks", None)
    board_list = List.objects.create(**fields)
    if tasks is not None:
        _replace_list_tasks(board_list, tasks, actor, source)

    _notify_board_activity(
        board,
        actor,
        Notification.EVENT_LIST_CREATED,
        f"New list in {board.name}",
        f'{display_name(actor)} created the list "{board_list.name}".',
        board_list=board_list,
        target_path=list_path(board_list),
    )
    return board_list


@transaction.atomic
def update_list(
    actor,
    data,
    instance,
    *,
    expected_updated_at,
    expected_revision=None,
    source="member",
):
    _lock_writer(instance)
    board_list = _locked_instance(actor, instance, List)
    validate_list_data(data, board_list)
    _check_updated_at(board_list, expected_updated_at)
    if "tasks" in data:
        _check_revision(board_list, expected_revision)
    fields = dict(data)
    tasks = fields.pop("tasks", None)
    for field, value in fields.items():
        setattr(board_list, field, value)
    board_list.save()
    if tasks is not None:
        _replace_list_tasks(board_list, tasks, actor, source)
        board_list.refresh_from_db()

    _notify_board_activity(
        board_list.board,
        actor,
        Notification.EVENT_LIST_UPDATED,
        f"List updated in {board_list.board.name}",
        f'{display_name(actor)} updated the list "{board_list.name}".',
        board_list=board_list,
        target_path=list_path(board_list),
    )
    return board_list


@transaction.atomic
def delete_list(actor, instance, *, expected_revision, source="member"):
    _lock_writer(instance)
    board_list = _locked_instance(actor, instance, List)
    board = board_list.board
    _check_revision(board_list, expected_revision)
    _notify_board_activity(
        board,
        actor,
        Notification.EVENT_LIST_DELETED,
        f"List deleted in {board.name}",
        f'{display_name(actor)} deleted the list "{board_list.name}".',
        target_path=board_path(board),
    )
    previous = set(board_list.tasks.values_list("pk", flat=True))
    activity.record_list_changes(board_list, previous, set(), actor, source)
    board_list.delete()


def _save_task(actor, task, fields, source):
    for field, value in fields.items():
        setattr(task, field, value)
    try:
        task.clean()
    except ModelValidationError as error:
        raise ValidationError(error.message_dict) from error
    task.save(actor=actor, source=source)


@transaction.atomic
def create_task(actor, data, *, source="member"):
    validate_task_data(actor, data)
    fields = {**data, "created_by": actor}
    board_list = fields.pop("list", None)
    board_id = board_list.board_id if board_list is not None else fields["board"].pk
    board = _locked_board(actor, board_id)
    fields["board"] = board
    task = Task()
    _save_task(actor, task, fields, source)
    if board_list is not None:
        _add_task_to_list(board_list, task)

    _notify_board_activity(
        board,
        actor,
        Notification.EVENT_TASK_CREATED,
        f"New task in {board.name}",
        f'{display_name(actor)} created "{task.text}".',
        board_list=board_list,
        task=task,
        target_path=list_path(board_list)
        if board_list is not None
        else board_path(board),
    )
    return task


def _locked_task(actor, instance, expected_updated_at):
    _lock_writer(instance)
    task = _locked_instance(actor, instance, Task)
    _check_updated_at(task, expected_updated_at)
    return task


@transaction.atomic
def update_task(actor, data, instance, *, expected_updated_at, source="member"):
    task = _locked_task(actor, instance, expected_updated_at)
    validate_task_data(actor, data, task)
    previous_status = task.status
    fields = dict(data)
    board_list = fields.pop("list", None)
    _save_task(actor, task, fields, source)
    if board_list is not None and _add_task_to_list(board_list, task):
        activity.record_list_changes(board_list, set(), {task.pk}, actor, source)

    board = task.board
    board_list = board_list or first_task_list(task)
    if previous_status != TaskStatus.COMPLETE and task.status == TaskStatus.COMPLETE:
        event_type = Notification.EVENT_TASK_COMPLETED
        title = f"Task completed in {board.name}"
        action = "completed"
    else:
        event_type = Notification.EVENT_TASK_UPDATED
        title = f"Task updated in {board.name}"
        action = "updated"
    _notify_board_activity(
        board,
        actor,
        event_type,
        title,
        f'{display_name(actor)} {action} "{task.text}".',
        board_list=board_list,
        task=task,
        target_path=list_path(board_list)
        if board_list is not None
        else board_path(board),
    )
    return task


@transaction.atomic
def delete_task(actor, instance, *, expected_updated_at):
    task = _locked_task(actor, instance, expected_updated_at)
    board = task.board
    _notify_board_activity(
        board,
        actor,
        Notification.EVENT_TASK_DELETED,
        f"Task deleted in {board.name}",
        f'{display_name(actor)} deleted "{task.text}".',
        target_path=board_path(board),
    )
    task.delete()


def task_activity(task, kind):
    events = task.activity.all()
    if kind == "comments":
        return events.filter(kind="comment")
    if kind == "history":
        return events.exclude(kind="comment")
    if kind == "status":
        return events.filter(kind="change", changes__has_key="status")
    return events


@transaction.atomic
def add_task_comment(actor, instance, body, *, source="member"):
    task = _locked_instance(actor, instance, Task)
    comment = activity.entry(task.pk, actor, "comment", body=body, source=source)
    comment.save()
    return comment


def ordered_ids(value):
    if not isinstance(value, list) or not value:
        raise ValidationError({"ordered_ids": ["Provide a non-empty list of ids."]})
    if len(value) > 1000:
        raise ValidationError({"ordered_ids": ["Use at most 1000 ids."]})
    try:
        value = [int(task_id) for task_id in value]
    except (TypeError, ValueError):
        raise ValidationError({"ordered_ids": ["All ids must be integers."]})
    if len(value) != len(set(value)):
        raise ValidationError({"ordered_ids": ["Duplicate ids are not allowed."]})
    return value


@transaction.atomic
def reorder_lists(actor, board_id, ids, *, visible_only=False):
    if board_id is None:
        raise ValidationError({"board": ["This field is required."]})
    ids = ordered_ids(ids)
    _locked_board(actor, board_id)
    board_lists = lists_for(actor, board_id=board_id)
    lists_by_id = {row.pk: row for row in board_lists.only("id")}
    if visible_only:
        visible_ids = set(
            visible_lists(actor, board_id=board_id).values_list("id", flat=True)
        )
        if set(ids) == visible_ids:
            # Keep each omitted list in its existing slot in the shared order.
            ordered = iter(ids)
            ids = [next(ordered) if pk in visible_ids else pk for pk in lists_by_id]
    if set(ids) != lists_by_id.keys():
        raise ValidationError(
            {
                "ordered_ids": [
                    "Ordered ids must include every accessible list in the board."
                ]
            }
        )
    for position, list_id in enumerate(ids):
        lists_by_id[list_id].position = position
    board_lists.bulk_update(
        lists_by_id.values(), ["position"], batch_size=POSITION_BATCH_SIZE
    )
    return visible_lists(actor, board_id=board_id) if visible_only else board_lists


@transaction.atomic
def reorder_tasks(actor, list_id, ids):
    if list_id is None:
        raise ValidationError({"list": ["This field is required."]})
    ids = ordered_ids(ids)
    board_list = get_object_or_404(List, pk=list_id)
    try:
        board_list = _locked_instance(actor, board_list, List)
    except PermissionDenied:
        raise PermissionDenied("You do not have access to this list.") from None
    tasks = tasks_for(actor)
    memberships = ListTask.objects.filter(list=board_list, task__in=tasks)
    by_task_id = {row.task_id: row for row in memberships.only("id", "task_id")}
    if set(ids) != by_task_id.keys():
        raise ValidationError(
            {
                "ordered_ids": [
                    "Ordered ids must include every accessible task in the list."
                ]
            }
        )
    for position, task_id in enumerate(ids):
        by_task_id[task_id].position = position
    memberships.bulk_update(
        by_task_id.values(), ["position"], batch_size=POSITION_BATCH_SIZE
    )
    tasks_by_id = {task.pk: task for task in tasks.filter(pk__in=ids)}
    return [tasks_by_id[task_id] for task_id in ids]
