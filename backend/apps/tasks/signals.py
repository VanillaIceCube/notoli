from django.conf import settings
from django.db.models.deletion import ProtectedError
from django.db.models.signals import m2m_changed, post_save, pre_delete
from django.dispatch import receiver

from .models import Board, List, Task


@receiver(pre_delete, sender=List)
def protect_populated_lists(sender, instance, origin, using, **kwargs):
    # Direct and bulk list deletes must not silently cascade. Board deletion
    # already authorizes the full cascade, including all of its tasks.
    if isinstance(origin, List) or getattr(origin, "model", None) is List:
        tasks = instance.tasks.using(using)
        if tasks.exists():
            raise ProtectedError("Only empty lists can be deleted.", tasks)


@receiver(m2m_changed, sender=Board.collaborators.through)
def unassign_removed_members(sender, instance, action, reverse, pk_set, **kwargs):
    if action not in {"post_remove", "post_clear"}:
        return
    if reverse:
        Task.objects.filter(assignee=instance).exclude(
            list__board__in=Board.objects.accessible_to(instance)
        ).unassign()
    else:
        instance.clear_ineligible_assignments(pk_set)


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def unassign_deactivated_user(sender, instance, created, update_fields, **kwargs):
    if (
        not created
        and not instance.is_active
        and (update_fields is None or "is_active" in update_fields)
    ):
        Task.objects.filter(assignee=instance).unassign()
