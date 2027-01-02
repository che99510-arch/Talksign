from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from common.realtime import publish_room

from . import groups
from .models import Message


def unexpired_q(prefix=''):
    return Q(**{f'{prefix}expires_at__isnull': True}) | Q(**{f'{prefix}expires_at__gt': timezone.now()})


def expires_at_for(conversation, now):
    if conversation.disappearing_seconds is None:
        return None
    return now + timedelta(seconds=conversation.disappearing_seconds)


def expire_due_messages(batch_size=200):
    now = timezone.now()
    removed = 0
    while True:
        ids = list(
            Message.objects.filter(expires_at__lte=now).order_by('pk').values_list('pk', flat=True)[:batch_size]
        )
        if not ids:
            return removed
        for message in Message.objects.filter(pk__in=ids).select_related('conversation'):
            _remove(message)
            removed += 1


def _remove(message):
    conversation = message.conversation
    message_id = message.pk
    was_pinned = message.pinned_at is not None
    with transaction.atomic():
        message.delete()
        publish_room(conversation.pk, 'message.deleted', {'id': message_id, 'conversation_id': conversation.pk})
        if was_pinned:
            publish_room(conversation.pk, 'message.pins', {'conversation_id': conversation.pk})
        groups.publish_changed(conversation)
