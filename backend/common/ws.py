import asyncio
import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import TokenError

from common.realtime import revocation_group

UNAUTHORIZED = 4401
FORBIDDEN = 4403
AUTH_TIMEOUT_SECONDS = 10
FRAME_BURST = 20
FRAMES_PER_SECOND = 5


class FrameBudget:
    def __init__(self, capacity, refill_per_second, clock=time.monotonic):
        self.capacity = capacity
        self.refill = refill_per_second
        self.clock = clock
        self.tokens = float(capacity)
        self.updated = clock()

    def take(self):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.refill)
        self.updated = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True


@database_sync_to_async
def validate_access_token(raw):
    authenticator = JWTAuthentication()
    try:
        token = authenticator.get_validated_token(raw)
        user = authenticator.get_user(token)
    except (AuthenticationFailed, TokenError):
        return None, None
    return user, token['exp']


def auth_token_from_frame(content):
    if not isinstance(content, dict) or content.get('type') != 'auth':
        return None
    token = content.get('token')
    return token if isinstance(token, str) and token else None


class SessionGuard:
    def init_session(self):
        self.user = None
        self.joined_groups = []
        self.tasks = [asyncio.create_task(self._close_if_unauthenticated())]

    async def guard_session(self, user_id, expires_at):
        await self.join_group(revocation_group(user_id))
        self.tasks.append(asyncio.create_task(self._close_at(expires_at)))

    async def join_group(self, group):
        await self.channel_layer.group_add(group, self.channel_name)
        self.joined_groups.append(group)

    async def release_session(self):
        for task in self.tasks:
            task.cancel()
        for group in self.joined_groups:
            await self.channel_layer.group_discard(group, self.channel_name)

    async def auth_revoked(self, event):
        await self.close(code=UNAUTHORIZED)

    async def _close_if_unauthenticated(self):
        await asyncio.sleep(AUTH_TIMEOUT_SECONDS)
        if self.user is None:
            await self.close(code=UNAUTHORIZED)

    async def _close_at(self, expires_at):
        await asyncio.sleep(max(0, expires_at - time.time()))
        await self.close(code=UNAUTHORIZED)


class AuthenticatedJsonConsumer(SessionGuard, AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.init_session()
        await self.accept()

    async def disconnect(self, code):
        await self.release_session()

    async def receive_json(self, content, **kwargs):
        if self.user is not None:
            return await self.handle_frame(content)
        token = auth_token_from_frame(content)
        if token is None:
            return await self.close(code=UNAUTHORIZED)
        user, expires_at = await validate_access_token(token)
        if user is None:
            return await self.close(code=UNAUTHORIZED)
        self.user = user
        await self.guard_session(user.pk, expires_at)
        if await self.session_started():
            await self.send_json({'type': 'session.ready', 'data': {}})

    async def session_started(self):
        return True

    async def handle_frame(self, content):
        pass
