import io
import json
from unittest import mock

from django.test import override_settings

from chat.models import Conversation, Participant
from common.testing import BridgeTestCase

from .models import Profile, PushToken, User
from .push import send_batch

ALICE_TOKEN = 'ExponentPushToken[alice-device]'
BOB_TOKEN = 'ExponentPushToken[bob-device]'


class PushTestCase(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = User.objects.create_user(email='alice@example.com', password='Correct-horse-42')
        self.bob = User.objects.create_user(email='bob@example.com', password='Correct-horse-42')
        Profile.objects.filter(user=self.bob).update(discoverable=True)
        self.conversation = Conversation.objects.create(
            kind=Conversation.Kind.DIRECT,
            direct_key=f'{self.alice.pk}:{self.bob.pk}',
            created_by=self.alice,
        )
        Participant.objects.bulk_create([
            Participant(conversation=self.conversation, user=self.alice),
            Participant(conversation=self.conversation, user=self.bob),
        ])


class PushTokenApiTests(PushTestCase):
    def test_registers_expo_token_for_signed_in_user(self):
        self.sign_in(self.alice)
        response = self.client.post('/api/auth/push-tokens/', {'token': ALICE_TOKEN, 'platform': 'ios'}, format='json')
        self.assertEqual(response.status_code, 204)
        self.assertEqual(PushToken.objects.get().user, self.alice)

    def test_rejects_values_that_are_not_expo_tokens(self):
        self.sign_in(self.alice)
        response = self.client.post('/api/auth/push-tokens/', {'token': 'abc', 'platform': 'ios'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(PushToken.objects.exists())

    def test_token_moves_to_the_user_who_registers_it_last(self):
        self.sign_in(self.alice)
        self.client.post('/api/auth/push-tokens/', {'token': ALICE_TOKEN, 'platform': 'ios'}, format='json')
        self.sign_in(self.bob)
        self.client.post('/api/auth/push-tokens/', {'token': ALICE_TOKEN, 'platform': 'ios'}, format='json')
        token = PushToken.objects.get()
        self.assertEqual(token.user, self.bob)

    def test_user_can_only_remove_their_own_token(self):
        PushToken.objects.create(user=self.alice, token=ALICE_TOKEN, platform='ios')
        self.sign_in(self.bob)
        response = self.client.delete('/api/auth/push-tokens/', {'token': ALICE_TOKEN}, format='json')
        self.assertEqual(response.status_code, 204)
        self.assertTrue(PushToken.objects.filter(token=ALICE_TOKEN).exists())

        self.sign_in(self.alice)
        self.client.delete('/api/auth/push-tokens/', {'token': ALICE_TOKEN}, format='json')
        self.assertFalse(PushToken.objects.exists())


class PushDeliveryTests(PushTestCase):
    def test_unregistered_devices_are_pruned_after_send(self):
        PushToken.objects.create(user=self.alice, token=ALICE_TOKEN, platform='ios')
        PushToken.objects.create(user=self.bob, token=BOB_TOKEN, platform='android')
        messages = [
            {'to': ALICE_TOKEN, 'title': 'BridgeSign', 'body': 'New message', 'data': {}, 'sound': 'default'},
            {'to': BOB_TOKEN, 'title': 'BridgeSign', 'body': 'New message', 'data': {}, 'sound': 'default'},
        ]
        expo_reply = json.dumps({
            'data': [
                {'status': 'ok'},
                {'status': 'error', 'details': {'error': 'DeviceNotRegistered'}},
            ],
        }).encode()

        with mock.patch('accounts.push.urllib.request.urlopen', return_value=io.BytesIO(expo_reply)) as urlopen:
            send_batch(messages)

        sent = json.loads(urlopen.call_args.args[0].data)
        self.assertEqual([m['to'] for m in sent], [ALICE_TOKEN, BOB_TOKEN])
        self.assertEqual(list(PushToken.objects.values_list('token', flat=True)), [ALICE_TOKEN])

    def test_network_failure_keeps_tokens(self):
        PushToken.objects.create(user=self.alice, token=ALICE_TOKEN, platform='ios')
        messages = [{'to': ALICE_TOKEN, 'title': 'BridgeSign', 'body': 'New message', 'data': {}, 'sound': 'default'}]
        with mock.patch('accounts.push.urllib.request.urlopen', side_effect=TimeoutError):
            send_batch(messages)
        self.assertTrue(PushToken.objects.filter(token=ALICE_TOKEN).exists())


class PushHookTests(PushTestCase):
    def test_push_is_off_by_default(self):
        self.sign_in(self.alice)
        with mock.patch('accounts.push._dispatch') as dispatch, self.captureOnCommitCallbacks(execute=True):
            self.client.post(
                f'/api/chat/conversations/{self.conversation.pk}/messages/',
                {'kind': 'text', 'body': 'Hello'},
                format='json',
            )
        dispatch.assert_not_called()

    @override_settings(EXPO_PUSH_ENABLED=True)
    def test_new_message_pushes_metadata_only_to_other_members(self):
        self.sign_in(self.alice)
        with mock.patch('accounts.push._dispatch') as dispatch, self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                f'/api/chat/conversations/{self.conversation.pk}/messages/',
                {'kind': 'text', 'body': 'Secret plans'},
                format='json',
            )
        self.assertEqual(response.status_code, 201)
        dispatch.assert_called_once_with(
            [self.bob.pk],
            'BridgeSign',
            'New message',
            {'type': 'message', 'conversation_id': self.conversation.pk},
        )
        self.assertNotIn('Secret plans', str(dispatch.call_args))

    @override_settings(EXPO_PUSH_ENABLED=True)
    def test_incoming_call_pushes_to_callee(self):
        self.sign_in(self.alice)
        with mock.patch('accounts.push._dispatch') as dispatch, self.captureOnCommitCallbacks(execute=True):
            response = self.client.post('/api/calls/', {'callee_id': self.bob.pk}, format='json')
        self.assertEqual(response.status_code, 201)
        dispatch.assert_called_once_with(
            [self.bob.pk],
            'BridgeSign',
            'Incoming call',
            {'type': 'call', 'call_id': response.json()['id']},
        )
