from common.presence import close_connection, open_connection
from common.realtime import publish_room, publish_user

from .models import Participant


def connected(user_id):
    if open_connection(user_id):
        _announce(user_id, online=True)


def disconnected(user_id):
    if close_connection(user_id):
        _announce(user_id, online=False)


def _announce(user_id, online):
    conversation_ids = list(
        Participant.objects.filter(user_id=user_id).values_list('conversation_id', flat=True)
    )
    partner_ids = set(
        Participant.objects.filter(conversation_id__in=conversation_ids)
        .exclude(user_id=user_id)
        .values_list('user_id', flat=True)
    )
    data = {'user_id': user_id, 'online': online}
    for conversation_id in conversation_ids:
        publish_room(conversation_id, 'presence.updated', data)
    for partner_id in partner_ids:
        publish_user(partner_id, 'presence.updated', data)
