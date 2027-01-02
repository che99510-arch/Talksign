from datetime import timedelta
from unittest.mock import patch

from channels.db import database_sync_to_async
from django.core.cache import cache
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import User
from common.presence import is_online
from common.realtime import revoke_sessions
from common.testing import BridgeTestCase, WebsocketCommunicator, open_session
from common.ws import FRAME_BURST
from config.asgi import application

from . import presence
from .models import Conversation, Participant


class RealtimeTestCase(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = User.objects.create_user(email='alice@example.com', password='Correct-horse-42')
        self.bob = User.objects.create_user(email='bob@example.com', password='Correct-horse-42')
        self.carol = User.objects.create_user(email='carol@example.com', password='Correct-horse-42')
        self.conversation = Conversation.objects.create(
            kind=Conversation.Kind.DIRECT,
            direct_key=f'{self.alice.pk}:{self.bob.pk}',
            created_by=self.alice,
        )
        Participant.objects.bulk_create([
            Participant(conversation=self.conversation, user=self.alice),
            Participant(conversation=self.conversation, user=self.bob),
        ])

    def chat_route(self):
        return f'/ws/chat/{self.conversation.pk}/'

    def messages_url(self):
        return f'/api/chat/conversations/{self.conversation.pk}/messages/'

    async def connect(self, route, user):
        return await open_session(application, route, user)

    async def http(self, user, method, url, **kwargs):
        def call():
            self.sign_in(user)
            with self.captureOnCommitCallbacks(execute=True):
                return getattr(self.client, method)(url, **kwargs)
        return await database_sync_to_async(call)()


class SocketAuthTests(RealtimeTestCase):
    async def test_invalid_or_missing_auth_frame_is_closed_as_unauthorized(self):
        for frame in ({'type': 'auth', 'token': 'garbage'}, {'type': 'auth', 'token': ''}, {'type': 'typing', 'active': True}):
            communicator = WebsocketCommunicator(application, '/ws/inbox/')
            connected, _ = await communicator.connect()
            self.assertTrue(connected)
            await communicator.send_json_to(frame)
            message = await communicator.receive_output()
            self.assertEqual(message['type'], 'websocket.close')
            self.assertEqual(message['code'], 4401)

    async def test_token_in_query_string_is_not_a_session(self):
        with patch('common.ws.AUTH_TIMEOUT_SECONDS', 0.05):
            communicator = WebsocketCommunicator(application, f'/ws/inbox/?token={AccessToken.for_user(self.alice)}')
            connected, _ = await communicator.connect()
            self.assertTrue(connected)
            message = await communicator.receive_output(timeout=2)
        self.assertEqual(message['code'], 4401)

    async def test_non_participant_is_closed_as_forbidden(self):
        communicator = WebsocketCommunicator(application, self.chat_route())
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        await communicator.send_json_to({'type': 'auth', 'token': str(AccessToken.for_user(self.carol))})
        message = await communicator.receive_output()
        self.assertEqual(message['code'], 4403)

    async def test_socket_closes_when_access_token_expires(self):
        token = AccessToken.for_user(self.alice)
        token.set_exp(lifetime=timedelta(seconds=3))
        communicator = WebsocketCommunicator(application, '/ws/inbox/')
        await communicator.connect()
        await communicator.send_json_to({'type': 'auth', 'token': str(token)})
        self.assertEqual(await communicator.receive_json_from(), {'type': 'session.ready', 'data': {}})
        message = await communicator.receive_output(timeout=5)
        self.assertEqual(message['code'], 4401)

    async def test_deleting_the_account_closes_every_open_socket(self):
        inbox = await self.connect('/ws/inbox/', self.bob)
        room = await self.connect(self.chat_route(), self.bob)
        await database_sync_to_async(self.revoke)(self.bob.pk)
        for communicator in (inbox, room):
            message = await communicator.receive_output(timeout=2)
            self.assertEqual(message['code'], 4401)

    def revoke(self, user_id):
        with self.captureOnCommitCallbacks(execute=True):
            revoke_sessions(user_id)


class ChatEventTests(RealtimeTestCase):
    async def test_message_reaches_room_members_and_inboxes(self):
        alice_room = await self.connect(self.chat_route(), self.alice)
        bob_room = await self.connect(self.chat_route(), self.bob)
        bob_inbox = await self.connect('/ws/inbox/', self.bob)

        response = await self.http(self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Hello Bob'}, format='json')
        self.assertEqual(response.status_code, 201)

        bob_event = await bob_room.receive_json_from()
        self.assertEqual(bob_event['type'], 'message.created')
        self.assertEqual(bob_event['data']['body'], 'Hello Bob')
        self.assertFalse(bob_event['data']['mine'])
        self.assertNotIn('media_url', bob_event['data'])

        alice_event = await alice_room.receive_json_from()
        self.assertTrue(alice_event['data']['mine'])

        inbox_event = await bob_inbox.receive_json_from()
        self.assertEqual(inbox_event, {'type': 'conversation.updated', 'data': {'conversation_id': self.conversation.pk}})

        for communicator in (alice_room, bob_room, bob_inbox):
            await communicator.disconnect()

    async def test_typing_is_relayed_to_others_not_back_to_sender(self):
        alice_room = await self.connect(self.chat_route(), self.alice)
        bob_room = await self.connect(self.chat_route(), self.bob)

        await alice_room.send_json_to({'type': 'typing', 'active': True})

        event = await bob_room.receive_json_from()
        self.assertEqual(event, {'type': 'typing', 'data': {'user_id': self.alice.pk, 'active': True}})
        await alice_room.receive_nothing()

        await alice_room.disconnect()
        await bob_room.disconnect()

    async def test_frame_bursts_are_rate_limited(self):
        with patch('chat.consumers.FRAMES_PER_SECOND', 0.001):
            alice_room = await self.connect(self.chat_route(), self.alice)
            bob_room = await self.connect(self.chat_route(), self.bob)

            for _ in range(60):
                await alice_room.send_json_to({'type': 'typing', 'active': True})

            await bob_room.receive_json_from()
            received = 1
            while not await bob_room.receive_nothing(timeout=1):
                await bob_room.receive_json_from()
                received += 1
        self.assertGreaterEqual(received, FRAME_BURST)
        self.assertLessEqual(received, FRAME_BURST + 5)

        await alice_room.disconnect()
        await bob_room.disconnect()

    async def test_malformed_indicator_frames_are_dropped(self):
        alice_room = await self.connect(self.chat_route(), self.alice)
        bob_room = await self.connect(self.chat_route(), self.bob)

        await alice_room.send_json_to({'type': 'typing', 'active': 'yes'})
        await alice_room.send_json_to({'type': 'message.created', 'active': True})
        await alice_room.send_json_to({'type': 'signing', 'active': True})

        event = await bob_room.receive_json_from()
        self.assertEqual(event['type'], 'signing')

        await alice_room.disconnect()
        await bob_room.disconnect()

    async def test_read_receipt_reaches_room(self):
        response = await self.http(self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Read me'}, format='json')
        message_id = response.json()['id']
        alice_room = await self.connect(self.chat_route(), self.alice)

        response = await self.http(self.bob, 'post', f'/api/chat/conversations/{self.conversation.pk}/read/')
        self.assertEqual(response.status_code, 200)

        event = await alice_room.receive_json_from()
        self.assertEqual(event, {
            'type': 'read.updated',
            'data': {'user_id': self.bob.pk, 'last_read_id': message_id},
        })
        await alice_room.disconnect()

    async def test_deleted_message_is_broadcast_to_room(self):
        response = await self.http(self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Oops'}, format='json')
        message_id = response.json()['id']
        bob_room = await self.connect(self.chat_route(), self.bob)

        response = await self.http(self.alice, 'delete', f'/api/chat/messages/{message_id}/')
        self.assertEqual(response.status_code, 204)

        event = await bob_room.receive_json_from()
        self.assertEqual(event, {
            'type': 'message.deleted',
            'data': {'id': message_id, 'conversation_id': self.conversation.pk},
        })
        await bob_room.disconnect()

    async def test_outsider_receives_no_conversation_events(self):
        carol_inbox = await self.connect('/ws/inbox/', self.carol)

        await self.http(self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Private'}, format='json')

        await carol_inbox.receive_nothing()
        await carol_inbox.disconnect()

    async def test_removed_member_open_socket_stops_receiving_room_events(self):
        bob_room = await self.connect(self.chat_route(), self.bob)
        await Participant.objects.filter(conversation=self.conversation, user=self.bob).adelete()

        await self.http(self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'After removal'}, format='json')

        message = await bob_room.receive_output(timeout=2)
        self.assertEqual(message['type'], 'websocket.close')
        self.assertEqual(message['code'], 4403)

    async def test_reply_preview_is_withheld_from_members_who_cannot_see_the_original(self):
        original = await self.http(
            self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Old news'}, format='json',
        )
        original_id = original.json()['id']
        await database_sync_to_async(Participant.objects.create)(
            conversation=self.conversation, user=self.carol, history_start_id=original_id,
        )
        bob_room = await self.connect(self.chat_route(), self.bob)
        carol_room = await self.connect(self.chat_route(), self.carol)

        response = await self.http(
            self.alice, 'post', self.messages_url(),
            data={'kind': 'text', 'body': 'Replying to that', 'reply_to_id': original_id}, format='json',
        )
        self.assertEqual(response.status_code, 201)

        bob_event = await bob_room.receive_json_from()
        self.assertEqual(bob_event['data']['reply_to_id'], original_id)
        self.assertEqual(
            bob_event['data']['reply_to'],
            {'id': original_id, 'sender_id': self.alice.pk, 'kind': 'text', 'body': 'Old news'},
        )

        carol_event = await carol_room.receive_json_from()
        self.assertEqual(carol_event['data']['body'], 'Replying to that')
        self.assertIsNone(carol_event['data']['reply_to_id'])
        self.assertIsNone(carol_event['data']['reply_to'])

        for communicator in (bob_room, carol_room):
            await communicator.disconnect()

    async def test_pin_changes_reach_room_members_so_they_refresh_the_banner(self):
        original = await self.http(
            self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Pin this'}, format='json',
        )
        bob_room = await self.connect(self.chat_route(), self.bob)

        response = await self.http(
            self.alice, 'put', f'/api/chat/messages/{original.json()["id"]}/pin/',
        )
        self.assertEqual(response.status_code, 200)

        event = await bob_room.receive_json_from()
        self.assertEqual(event, {'type': 'message.pins', 'data': {'conversation_id': self.conversation.pk}})
        await bob_room.disconnect()

    async def test_reactions_on_messages_a_late_joiner_cannot_see_are_withheld(self):
        original = await self.http(
            self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Before carol'}, format='json',
        )
        original_id = original.json()['id']
        await database_sync_to_async(Participant.objects.create)(
            conversation=self.conversation, user=self.carol, history_start_id=original_id,
        )
        carol_room = await self.connect(self.chat_route(), self.carol)
        bob_room = await self.connect(self.chat_route(), self.bob)

        await self.http(self.bob, 'put', f'/api/chat/messages/{original_id}/reaction/', data={'emoji': '👍'}, format='json')
        await self.http(self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Next'}, format='json')

        bob_event = await bob_room.receive_json_from()
        self.assertEqual(bob_event['type'], 'message.reactions')
        carol_event = await carol_room.receive_json_from()
        self.assertEqual(carol_event['type'], 'message.created')
        self.assertEqual(carol_event['data']['body'], 'Next')
        for communicator in (bob_room, carol_room):
            await communicator.disconnect()

    async def test_anonymous_poll_votes_show_each_viewer_only_their_own_choice(self):
        poll = await self.http(
            self.alice, 'post', f'/api/chat/conversations/{self.conversation.pk}/polls/',
            data={'question': 'Secret?', 'options': ['Yes', 'No'], 'anonymous': True}, format='json',
        )
        poll_id = poll.json()['id']
        option_id = poll.json()['poll']['options'][0]['id']
        alice_room = await self.connect(self.chat_route(), self.alice)
        bob_room = await self.connect(self.chat_route(), self.bob)

        response = await self.http(
            self.bob, 'put', f'/api/chat/messages/{poll_id}/poll/vote/',
            data={'option_ids': [option_id]}, format='json',
        )
        self.assertEqual(response.status_code, 200)

        alice_event = await alice_room.receive_json_from()
        bob_event = await bob_room.receive_json_from()
        self.assertEqual(alice_event['data']['poll']['votes'], [{'user_id': None, 'option_id': option_id}])
        self.assertEqual(bob_event['data']['poll']['votes'], [{'user_id': self.bob.pk, 'option_id': option_id}])
        for communicator in (alice_room, bob_room):
            await communicator.disconnect()

    async def test_poll_votes_reach_members_who_can_see_the_poll_only(self):
        poll = await self.http(
            self.alice, 'post', f'/api/chat/conversations/{self.conversation.pk}/polls/',
            data={'question': 'Tea or coffee?', 'options': ['Tea', 'Coffee']}, format='json',
        )
        poll_id = poll.json()['id']
        option_id = poll.json()['poll']['options'][0]['id']
        await database_sync_to_async(Participant.objects.create)(
            conversation=self.conversation, user=self.carol, history_start_id=poll_id,
        )
        carol_room = await self.connect(self.chat_route(), self.carol)
        bob_room = await self.connect(self.chat_route(), self.bob)

        response = await self.http(
            self.bob, 'put', f'/api/chat/messages/{poll_id}/poll/vote/',
            data={'option_ids': [option_id]}, format='json',
        )
        self.assertEqual(response.status_code, 200)
        await self.http(self.alice, 'post', self.messages_url(), data={'kind': 'text', 'body': 'Next'}, format='json')

        bob_event = await bob_room.receive_json_from()
        self.assertEqual(bob_event['type'], 'poll.updated')
        self.assertEqual(bob_event['data']['poll']['votes'], [{'user_id': self.bob.pk, 'option_id': option_id}])
        carol_event = await carol_room.receive_json_from()
        self.assertEqual(carol_event['type'], 'message.created')
        for communicator in (bob_room, carol_room):
            await communicator.disconnect()


class PresenceTests(RealtimeTestCase):
    def setUp(self):
        super().setUp()
        cache.clear()

    def tearDown(self):
        cache.clear()
        super().tearDown()

    def capture_presence(self, change, user_id):
        with self.captureOnCommitCallbacks(execute=True):
            change(user_id)

    async def test_presence_lasts_until_the_last_socket_closes(self):
        inbox = await self.connect('/ws/inbox/', self.alice)
        room = await self.connect(self.chat_route(), self.alice)
        self.assertTrue(await database_sync_to_async(is_online)(self.alice.pk))
        await inbox.disconnect()
        self.assertTrue(await database_sync_to_async(is_online)(self.alice.pk))
        await room.disconnect()
        self.assertFalse(await database_sync_to_async(is_online)(self.alice.pk))

    async def test_first_and_last_connection_are_announced_to_partners(self):
        bob_inbox = await self.connect('/ws/inbox/', self.bob)

        await database_sync_to_async(self.capture_presence)(presence.connected, self.alice.pk)
        self.assertEqual(
            await bob_inbox.receive_json_from(),
            {'type': 'presence.updated', 'data': {'user_id': self.alice.pk, 'online': True}},
        )

        await database_sync_to_async(self.capture_presence)(presence.disconnected, self.alice.pk)
        self.assertEqual(
            await bob_inbox.receive_json_from(),
            {'type': 'presence.updated', 'data': {'user_id': self.alice.pk, 'online': False}},
        )
        await bob_inbox.disconnect()

