from django.conf import settings
from django.core.exceptions import ValidationError
from django.db.models.signals import m2m_changed, post_save
from django.dispatch import receiver
from django.utils import timezone

from .models import Board, List, Task


@receiver(m2m_changed, sender=Board.collaborators.through)
def unassign_removed_members(sender, instance, action, reverse, pk_set, **kwargs):
    if action not in {"post_remove", "post_clear"}:
        return
    if reverse:
        Task.objects.filter(assignee=instance).exclude(
            board__in=Board.objects.accessible_to(instance)
        ).update(assignee=None, updated_by=None, updated_at=timezone.now())
    else:
        instance.clear_ineligible_assignments(pk_set)


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def unassign_deactivated_user(sender, instance, created, update_fields, **kwargs):
    if (
        not created
        and not instance.is_active
        and (update_fields is None or "is_active" in update_fields)
    ):
        Task.objects.filter(assignee=instance).update(
            assignee=None, updated_by=None, updated_at=timezone.now()
        )


@receiver(m2m_changed, sender=List.tasks.through)
def enforce_task_board_boundary(
    sender, instance, action, reverse, model, pk_set, **kwargs
):
    """Allow tasks to appear in multiple lists within the same board."""

    if action != "pre_add" or not pk_set:
        return

    if reverse:
        # instance is a Task; pk_set contains List IDs.
        task = instance
        if List.objects.filter(id__in=pk_set).exclude(board_id=task.board_id).exists():
            raise ValidationError("Cannot add a task to a list in a different board.")
        return

    # instance is a List; pk_set contains Task IDs.
    board_list = instance
    if (
        Task.objects.filter(id__in=pk_set)
        .exclude(board_id=board_list.board_id)
        .exists()
    ):
        raise ValidationError("Cannot add tasks from a different board.")
