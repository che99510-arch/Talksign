import base64
import hashlib
import hmac
import json
import time
from dataclasses import dataclass

from django.conf import settings

TOKEN_TTL_SECONDS = 60 * 60


@dataclass(frozen=True)
class MediaCredentials:
    url: str
    token: str
    room: str


class LiveKitProvider:
    def __init__(self, url, api_key, api_secret, ttl_seconds=TOKEN_TTL_SECONDS):
        self.url = url
        self.api_key = api_key
        self.api_secret = api_secret
        self.ttl_seconds = ttl_seconds

    def credentials(self, room, identity, name, *, can_publish=True, hidden=False):
        now = int(time.time())
        claims = {
            'iss': self.api_key,
            'sub': identity,
            'name': name,
            'nbf': now,
            'exp': now + self.ttl_seconds,
            'video': {
                'room': room,
                'roomJoin': True,
                'canPublish': can_publish,
                'canSubscribe': True,
                'canPublishData': True,
                'hidden': hidden,
            },
        }
        return MediaCredentials(url=self.url, token=sign_hs256(claims, self.api_secret), room=room)


def media_provider():
    if not (settings.LIVEKIT_URL and settings.LIVEKIT_API_KEY and settings.LIVEKIT_API_SECRET):
        return None
    return LiveKitProvider(settings.LIVEKIT_URL, settings.LIVEKIT_API_KEY, settings.LIVEKIT_API_SECRET)


def _b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode()


def sign_hs256(claims, secret):
    header = _b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}, separators=(',', ':')).encode())
    payload = _b64(json.dumps(claims, separators=(',', ':')).encode())
    signing_input = f'{header}.{payload}'
    signature = hmac.new(secret.encode(), signing_input.encode(), hashlib.sha256).digest()
    return f'{signing_input}.{_b64(signature)}'
