import base64
import hashlib
import hmac
import json
import time

from django.test import override_settings

from accounts.models import User
from common.testing import BridgeTestCase

from .media import sign_hs256
from .models import CallLog

CALLS = '/api/calls/'
PASSWORD = 'Sign-language-2026!'
LIVEKIT = {
    'LIVEKIT_URL': 'wss://media.example.test',
    'LIVEKIT_API_KEY': 'APIkeytest',
    'LIVEKIT_API_SECRET': 'secret-for-tests-only-0123456789',
}


def decode_grant(token, secret):
    header_b64, payload_b64, signature_b64 = token.split('.')
    signing_input = f'{header_b64}.{payload_b64}'.encode()
    expected = hmac.new(secret.encode(), signing_input, hashlib.sha256).digest()
    pad = lambda s: s + '=' * (-len(s) % 4)  # noqa: E731
    assert hmac.compare_digest(base64.urlsafe_b64decode(pad(signature_b64)), expected)
    return json.loads(base64.urlsafe_b64decode(pad(payload_b64)))


class CallMediaTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.make_user('alice')
        self.bob = self.make_user('bob')
        self.carol = self.make_user('carol')
        self.sign_in(self.alice)

    def make_user(self, username):
        user = User.objects.create_user(email=f'{username}@example.com', password=PASSWORD)
        user.profile.discoverable = True
        user.profile.display_name = username.title()
        user.profile.save()
        return user

    def start_call(self, media=None):
        body = {'callee_id': self.bob.pk, **({'media': media} if media else {})}
        res = self.client.post(CALLS, body, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def answer(self, call_id):
        self.sign_in(self.bob)
        self.client.post(f'{CALLS}{call_id}/answer/')
        self.sign_in(self.alice)

    def test_media_defaults_to_audio_and_accepts_video(self):
        first = self.start_call()
        self.assertEqual(first['media'], 'audio')
        self.client.post(f"{CALLS}{first['id']}/end/")
        self.assertEqual(self.start_call('video')['media'], 'video')

    def test_unknown_media_is_rejected(self):
        res = self.client.post(CALLS, {'callee_id': self.bob.pk, 'media': 'hologram'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_payload_names_the_other_person(self):
        call = self.start_call()
        self.assertEqual(call['peer'], {'id': self.bob.pk, 'display_name': 'Bob', 'comm_mode': None, 'online': False})
        self.sign_in(self.bob)
        self.assertEqual(self.client.get(f"{CALLS}{call['id']}/").json()['peer']['display_name'], 'Alice')

    def test_token_waits_until_the_call_is_answered(self):
        call = self.start_call()
        with override_settings(**LIVEKIT):
            res = self.client.post(f"{CALLS}{call['id']}/media-token/")
        self.assertEqual(res.status_code, 409)

    def test_token_is_unavailable_without_livekit_configuration(self):
        call = self.start_call()
        self.answer(call['id'])
        with override_settings(LIVEKIT_URL='', LIVEKIT_API_KEY='', LIVEKIT_API_SECRET=''):
            res = self.client.post(f"{CALLS}{call['id']}/media-token/")
        self.assertEqual(res.status_code, 503)

    def test_both_participants_get_a_scoped_livekit_grant(self):
        call = self.start_call('video')
        self.answer(call['id'])
        room = f"call-{call['id']}"
        with override_settings(**LIVEKIT):
            caller = self.client.post(f"{CALLS}{call['id']}/media-token/").json()
            self.sign_in(self.bob)
            callee = self.client.post(f"{CALLS}{call['id']}/media-token/").json()

        self.assertEqual(caller['room'], room)
        self.assertEqual(caller['url'], LIVEKIT['LIVEKIT_URL'])
        for token, user in ((caller['token'], self.alice), (callee['token'], self.bob)):
            grant = decode_grant(token, LIVEKIT['LIVEKIT_API_SECRET'])
            self.assertEqual(grant['iss'], LIVEKIT['LIVEKIT_API_KEY'])
            self.assertEqual(grant['sub'], f'user-{user.pk}')
            self.assertGreater(grant['exp'], time.time())
            self.assertEqual(grant['video']['room'], room)
            self.assertTrue(grant['video']['roomJoin'])

    def test_a_grant_signed_with_another_secret_does_not_verify(self):
        token = sign_hs256({'iss': 'k', 'sub': 'x'}, 'one-secret-0123456789abcdef')
        with self.assertRaises(AssertionError):
            decode_grant(token, 'another-secret-0123456789abcd')

    def test_outsiders_cannot_get_a_token(self):
        call = self.start_call()
        self.answer(call['id'])
        self.sign_in(self.carol)
        with override_settings(**LIVEKIT):
            res = self.client.post(f"{CALLS}{call['id']}/media-token/")
        self.assertEqual(res.status_code, 404)

    def test_ended_calls_do_not_issue_tokens(self):
        call = self.start_call()
        self.answer(call['id'])
        self.client.post(f"{CALLS}{call['id']}/end/")
        with override_settings(**LIVEKIT):
            res = self.client.post(f"{CALLS}{call['id']}/media-token/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(CallLog.objects.get(pk=call['id']).status, CallLog.Status.ENDED)
