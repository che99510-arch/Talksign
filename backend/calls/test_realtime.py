from channels.db import database_sync_to_async

from accounts.models import Profile, User
from common.testing import BridgeTestCase, open_session
from config.asgi import application


class CallRealtimeTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = User.objects.create_user(email='alice@example.com', password='Correct-horse-42')
        self.bob = User.objects.create_user(email='bob@example.com', password='Correct-horse-42')
        Profile.objects.filter(user=self.bob).update(discoverable=True)

    async def connect_inbox(self, user):
        return await open_session(application, '/ws/inbox/', user)

    async def http(self, user, method, url, **kwargs):
        def call():
            self.sign_in(user)
            with self.captureOnCommitCallbacks(execute=True):
                return getattr(self.client, method)(url, **kwargs)
        return await database_sync_to_async(call)()

    async def test_call_state_is_pushed_to_both_inboxes(self):
        alice_inbox = await self.connect_inbox(self.alice)
        bob_inbox = await self.connect_inbox(self.bob)

        response = await self.http(self.alice, 'post', '/api/calls/', data={'callee_id': self.bob.pk}, format='json')
        self.assertEqual(response.status_code, 201)
        call_id = response.json()['id']

        alice_event = await alice_inbox.receive_json_from()
        self.assertEqual(alice_event['type'], 'call.updated')
        self.assertEqual(alice_event['data']['direction'], 'outgoing')
        self.assertEqual(alice_event['data']['status'], 'ringing')

        bob_event = await bob_inbox.receive_json_from()
        self.assertEqual(bob_event['data']['direction'], 'incoming')
        self.assertEqual(bob_event['data']['status'], 'ringing')

        response = await self.http(self.bob, 'post', f'/api/calls/{call_id}/answer/')
        self.assertEqual(response.status_code, 200)

        for inbox in (bob_inbox, alice_inbox):
            event = await inbox.receive_json_from()
            self.assertEqual(event['data']['id'], call_id)
            self.assertEqual(event['data']['status'], 'active')

        await alice_inbox.disconnect()
        await bob_inbox.disconnect()
