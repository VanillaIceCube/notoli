"""Read-only Notoli queries and authoritative actor-scoped lookups."""

from django.core.exceptions import PermissionDenied
from django.db.models import Max

from apps.notifications import services as notifications
from apps.settings import services as account_settings
from apps.tasks import services as tasks
from apps.tasks.models import Board, List, Task
from apps.tasks.serializers import (
    TaskActivitySerializer,
    UserSummarySerializer,
)

from .results import json_value, notification_result, page, summary, task_result

READ_OPERATIONS = {
    "list_visibility",
    "get_settings",
    "list_boards",
    "list_lists",
    "get_tasks",
    "get_board_collaborators",
    "get_board",
    "get_list",
    "list_board_tasks",
    "get_task",
    "get_task_activity",
    "list_notifications",
    "get_notification",
}


def board_for(user, board_id):
    board = tasks.boards_for(user).select_related("owner").filter(pk=board_id).first()
    if board is None:
        raise PermissionDenied("Board not found or no longer accessible.")
    return board


def accessible_list(user, list_id):
    row = tasks.lists_for(user).filter(pk=list_id).first()
    if row is None:
        raise PermissionDenied("List not found or no longer accessible.")
    return row


def task_for(user, board_id, task_id):
    row = tasks.tasks_for(user, board_id=board_id).filter(pk=task_id).first()
    if row is None:
        raise PermissionDenied("Task not found in this board or no longer accessible.")
    return row


def notification_for(user, notification_id):
    row = notifications.notifications_for(user).filter(pk=notification_id).first()
    if row is None:
        raise PermissionDenied("Notification not found or not yours.")
    return row


def execute(user, operation, **args):
    if operation == "list_visibility":
        board_id = args.get("board_id")
        if board_id is not None:
            board_for(user, board_id)
        rows = tasks.visibility_rows(
            user, "list" if board_id is not None else "board", board_id=board_id
        )
        return page(rows, args["limit"], args["offset"], dict)
    if operation == "get_settings":
        return account_settings.get_settings(user)
    if operation == "list_boards":
        rows = tasks.visible_boards(user).order_by("id")
        if args["query"]:
            rows = rows.filter(name__icontains=args["query"])
        return page(rows, args["limit"], args["offset"], summary)
    if operation == "list_lists":
        discover = (
            tasks.lists_for if args.get("include_hidden") else tasks.visible_lists
        )
        return page(
            discover(user, board_id=args["board_id"]),
            args["limit"],
            args["offset"],
            summary,
        )
    if operation == "get_board":
        return summary(board_for(user, args["board_id"]))
    if operation == "get_list":
        return summary(accessible_list(user, args["list_id"]))
    if operation == "get_tasks":
        board_list = accessible_list(user, args["list_id"])
        rows = tasks.tasks_for(
            user, board_id=board_list.board_id, list_id=board_list.pk
        )
        return page(
            tasks.filter_task_listing(rows, user, args),
            args["limit"],
            args["offset"],
            task_result,
        )
    if operation == "list_board_tasks":
        rows = tasks.tasks_for(user, board_id=args["board_id"]).order_by("id")
        return page(
            tasks.filter_task_listing(rows, user, args),
            args["limit"],
            args["offset"],
            task_result,
        )
    if operation == "get_task":
        task = task_for(user, args["board_id"], args["task_id"])
        return {
            **task_result(task),
            "board_name": task.board.name,
            "list_name": task.list.name,
        }
    if operation == "get_task_activity":
        task = task_for(user, args["board_id"], args["task_id"])
        return page(
            tasks.task_activity(task, args["kind"]).order_by("id"),
            args["limit"],
            args["offset"],
            lambda event: TaskActivitySerializer(event).data,
        )
    if operation == "get_board_collaborators":
        board = board_for(user, args["board_id"])
        return {
            "board_id": board.pk,
            "board_name": board.name,
            "sharing_level": "board",
            "can_manage_collaborators": board.owner_id == user.pk,
            "owner": dict(UserSummarySerializer(board.owner).data),
            **page(
                board.collaborators.order_by("username", "id"),
                args["limit"],
                args["offset"],
                lambda member: dict(UserSummarySerializer(member).data),
            ),
        }
    if operation == "list_notifications":
        rows = notifications.notifications_for(user)
        if args.get("unread_only"):
            rows = rows.filter(is_read=False)
        return page(rows, args["limit"], args["offset"], notification_result)
    if operation == "get_notification":
        return notification_result(notification_for(user, args["notification_id"]))
    raise ValueError("Unknown read operation.")


def selected_rows(queryset):
    rows = list(queryset[:201])
    if len(rows) > 200:
        raise ValueError(
            "At most 200 affected records per collection can be approved. Use Notoli for larger changes."
        )
    return rows


def _profile(user):
    return {
        "id": user.pk,
        "username": user.get_username(),
        "email": user.email,
        "is_active": user.is_active,
    }


def snapshot(user, action, args, selected_ids):
    """Lock the board before reading its complete, never clipped impact."""
    if action in {"delete_notification", "clear_notifications"}:
        rows = notifications.notifications_for(user).select_for_update()
        ids = (
            [args["notification_id"]]
            if action == "delete_notification"
            else selected_ids
        )
        data = selected_rows(rows.filter(pk__in=ids).order_by("pk").values())
        if len(data) != len(ids):
            raise PermissionDenied(
                "Notification selection changed or is no longer yours."
            )
        return json_value({"notifications": data}, 262144)
    if "list_id" in args:
        board_list = accessible_list(user, args["list_id"])
        board_id = board_list.board_id
    else:
        board_id = args["board_id"]
    board = tasks._locked_board(user, board_id)
    if action in {
        "delete_board",
        "remove_board_collaborator",
    }:
        tasks.require_owner(user, board)
    current = {
        "board": Board.objects.values().get(pk=board.pk),
        "owner": _profile(board.owner),
        "collaborators": [
            _profile(row) for row in selected_rows(board.collaborators.order_by("pk"))
        ],
    }
    lists = List.objects.filter(board=board).order_by("pk")
    board_tasks = Task.objects.filter(list__board=board).order_by("pk")
    if action == "delete_list":
        lists = lists.filter(pk=args["list_id"])
        board_tasks = board_tasks.filter(list_id=args["list_id"])
        if board_tasks.exists():
            raise ValueError(
                "Only empty lists can be deleted. Hide the list to keep its tasks."
            )
    elif action == "delete_task":
        task = task_for(user, board.pk, args["task_id"])
        board_tasks = board_tasks.filter(pk=task.pk)
        lists = lists.filter(pk=task.list_id)
    if action in {"delete_task", "delete_board"}:
        # New comments are deleted with their tasks but don't change task.updated_at.
        board_tasks = board_tasks.annotate(last_activity=Max("activity__id"))
    current.update(
        lists=selected_rows(lists.values()),
        tasks=selected_rows(board_tasks.values()),
    )
    if action == "remove_board_collaborator":
        target = (
            board.collaborators.select_for_update().filter(pk=args["user_id"]).first()
        )
        if target is None or target.pk == board.owner_id:
            raise ValueError("That account is not a removable collaborator.")
        current["sharing_target"] = _profile(target)
    return json_value(current, 262144)


def require_replay_access(user, action, output):
    """Cached shared-board data still requires present access, not an old grant."""
    if action in {"create_board", "update_board", "reorder_lists"}:
        board_for(user, output["id"])
    elif "board_id" in output and action not in {"update_notification"}:
        board_for(user, output["board_id"])
    elif action == "reorder_tasks":
        accessible_list(user, output["id"])
