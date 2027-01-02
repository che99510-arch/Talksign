import json
import logging
import threading
import urllib.error
import urllib.request

from django.conf import settings
from django.db import connection, transaction

from .models import PushToken

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
BATCH_SIZE = 100
DEVICE_NOT_REGISTERED = 'DeviceNotRegistered'


def notify_users(user_ids, *, title, body, data):
    user_ids = list(user_ids)
    if not settings.EXPO_PUSH_ENABLED or not user_ids:
        return
    transaction.on_commit(lambda: _dispatch(user_ids, title, body, data))


def _dispatch(user_ids, title, body, data):
    threading.Thread(target=_deliver, args=(user_ids, title, body, data), daemon=True).start()


def _deliver(user_ids, title, body, data):
    try:
        tokens = PushToken.objects.filter(user_id__in=user_ids).values_list('token', flat=True)
        messages = [
            {'to': token, 'title': title, 'body': body, 'data': data, 'sound': 'default'}
            for token in tokens
        ]
        for start in range(0, len(messages), BATCH_SIZE):
            send_batch(messages[start:start + BATCH_SIZE])
    finally:
        connection.close()


def send_batch(messages):
    request = urllib.request.Request(
        EXPO_PUSH_URL,
        data=json.dumps(messages).encode(),
        headers={'Content-Type': 'application/json', 'Accept': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            tickets = json.load(response).get('data', [])
    except (urllib.error.URLError, TimeoutError, ValueError):
        logger.warning('push.send failed count=%s', len(messages))
        return
    dead = [
        message['to']
        for message, ticket in zip(messages, tickets)
        if ticket.get('status') == 'error'
        and (ticket.get('details') or {}).get('error') == DEVICE_NOT_REGISTERED
    ]
    if dead:
        PushToken.objects.filter(token__in=dead).delete()
        logger.info('push.pruned tokens=%s', len(dead))
