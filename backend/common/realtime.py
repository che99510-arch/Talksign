import json
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction

logger = logging.getLogger(__name__)


def user_group(user_id):
    return f'user_{user_id}'


def room_group(conversation_id):
    return f'chat_{conversation_id}'


def revocation_group(user_id):
    return f'revoke_{user_id}'


def publish_user(user_id, event, data):
    _publish(user_group(user_id), event, data)


def publish_room(conversation_id, event, data):
    _publish(room_group(conversation_id), event, data)


def revoke_sessions(user_id):
    group = revocation_group(user_id)
    transaction.on_commit(lambda: _send(group, {'type': 'auth.revoked'}))


def _publish(group, event, data):
    payload = {
        'type': 'realtime.event',
        'event': event,
        'data': json.loads(json.dumps(data, cls=DjangoJSONEncoder)),
    }
    transaction.on_commit(lambda: _send(group, payload))


def _send(group, payload):
    try:
        async_to_sync(get_channel_layer().group_send)(group, payload)
    except Exception:
        logger.exception('realtime.publish failed group=%s type=%s', group, payload['type'])
