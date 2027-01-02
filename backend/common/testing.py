import shutil
import tempfile
from unittest import mock

from channels import testing as channels_testing
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken


# A hosted Redis adds tens of milliseconds per channel-layer hop; channels' 1s default is too tight.
REALTIME_TIMEOUT = 10


class WebsocketCommunicator(channels_testing.WebsocketCommunicator):
    async def receive_output(self, timeout=REALTIME_TIMEOUT):
        return await super().receive_output(timeout=timeout)

    async def receive_json_from(self, timeout=REALTIME_TIMEOUT):
        return await super().receive_json_from(timeout=timeout)


MP4_BYTES = b'\x00\x00\x00\x18ftypisom' + b'\x00' * 256
M4A_BYTES = b'\x00\x00\x00\x20ftypM4A ' + b'\x00' * 256
WEBM_BYTES = b'\x1a\x45\xdf\xa3' + b'\x00' * 256
OGG_BYTES = b'OggS' + b'\x00' * 256


class BridgeTestCase(APITestCase):
    @classmethod
    def setUpClass(cls):
        cls._private_root = tempfile.mkdtemp(prefix='bt-private-')
        cls._media_root = tempfile.mkdtemp(prefix='bt-media-')
        cls._settings_override = override_settings(
            PRIVATE_MEDIA_ROOT=cls._private_root,
            MEDIA_ROOT=cls._media_root,
        )
        cls._settings_override.enable()
        # Closing "stale" connections inside a TestCase transaction closes the test's Postgres
        # connection, so the cleanup hooks run by channels and the sweeper commands are no-ops here.
        cls._close_patches = [
            mock.patch(target, lambda: None)
            for target in (
                'channels.db.close_old_connections',
                'calls.management.commands.expire_calls.close_old_connections',
                'chat.management.commands.expire_messages.close_old_connections',
            )
        ]
        for patch in cls._close_patches:
            patch.start()
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        for patch in cls._close_patches:
            patch.stop()
        cls._settings_override.disable()
        shutil.rmtree(cls._private_root, ignore_errors=True)
        shutil.rmtree(cls._media_root, ignore_errors=True)

    def setUp(self):
        cache.clear()

    def sign_in(self, user):
        access = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        return self.client


async def open_session(application, path, user):
    communicator = WebsocketCommunicator(application, path)
    connected, _ = await communicator.connect()
    assert connected
    await communicator.send_json_to({'type': 'auth', 'token': str(AccessToken.for_user(user))})
    assert await communicator.receive_json_from() == {'type': 'session.ready', 'data': {}}
    return communicator
