from datetime import timedelta

from django.utils import timezone

from accounts.models import User
from common.testing import BridgeTestCase

from .models import CallLog

CALLS = '/api/calls/'
PASSWORD = 'Sign-language-2026!'


class CallTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.make_user('alice')
        self.bob = self.make_user('bob')
        self.dave = self.make_user('dave')
        self.carol = self.make_user('carol', discoverable=False)
        self.sign_in(self.alice)

    def make_user(self, username, discoverable=True):
        user = User.objects.create_user(email=f'{username}@example.com', password=PASSWORD)
        user.profile.discoverable = discoverable
        user.profile.save()
        return user

    def start_call(self, callee):
        res = self.client.post(CALLS, {'callee_id': callee.pk}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['id']

    def action(self, call_id, name):
        return self.client.post(f'{CALLS}{call_id}/{name}/')

    def test_create_call_is_ringing_and_directional(self):
        call_id = self.start_call(self.bob)
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').json()['status'], 'ringing')
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').json()['direction'], 'outgoing')
        self.sign_in(self.bob)
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').json()['direction'], 'incoming')

    def test_callee_must_be_discoverable_and_not_self(self):
        self.assertEqual(self.client.post(CALLS, {'callee_id': self.carol.pk}, format='json').status_code, 400)
        self.assertEqual(self.client.post(CALLS, {'callee_id': self.alice.pk}, format='json').status_code, 400)

    def test_busy_users_cannot_start_or_receive_another_call(self):
        self.start_call(self.bob)
        self.assertEqual(self.client.post(CALLS, {'callee_id': self.dave.pk}, format='json').status_code, 409)
        self.sign_in(self.dave)
        self.assertEqual(self.client.post(CALLS, {'callee_id': self.bob.pk}, format='json').status_code, 409)

    def test_only_the_callee_can_answer(self):
        call_id = self.start_call(self.bob)
        self.assertEqual(self.action(call_id, 'answer').status_code, 403)

        self.sign_in(self.bob)
        res = self.action(call_id, 'answer')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['status'], 'active')
        self.assertIsNotNone(res.json()['answered_at'])
        self.assertEqual(self.action(call_id, 'answer').status_code, 409)

    def test_decline_finishes_the_call(self):
        call_id = self.start_call(self.bob)
        self.sign_in(self.bob)
        self.assertEqual(self.action(call_id, 'decline').json()['status'], 'declined')
        self.assertEqual(self.action(call_id, 'answer').status_code, 409)

    def test_caller_can_cancel_a_ringing_call_but_callee_must_decline(self):
        call_id = self.start_call(self.bob)
        self.sign_in(self.bob)
        res = self.action(call_id, 'end')
        self.assertEqual(res.status_code, 409)
        self.assertIn('Decline', res.json()['detail'])

        self.sign_in(self.alice)
        self.assertEqual(self.action(call_id, 'end').json()['status'], 'cancelled')

    def test_active_call_ends_with_duration_for_either_party(self):
        call_id = self.start_call(self.bob)
        self.sign_in(self.bob)
        self.action(call_id, 'answer')
        CallLog.objects.filter(pk=call_id).update(answered_at=timezone.now() - timedelta(seconds=7))

        res = self.action(call_id, 'end')
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['status'], 'ended')
        self.assertGreaterEqual(body['duration_seconds'], 7)
        self.assertEqual(self.action(call_id, 'end').status_code, 409)

    def test_non_participants_cannot_see_or_act_on_a_call(self):
        call_id = self.start_call(self.bob)
        self.sign_in(self.carol)
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').status_code, 404)
        self.assertEqual(self.action(call_id, 'end').status_code, 404)

    def test_list_filters_by_status_and_direction(self):
        first = self.start_call(self.bob)
        self.action(first, 'end')
        self.start_call(self.dave)

        all_calls = self.client.get(CALLS).json()['results']
        self.assertEqual(len(all_calls), 2)

        cancelled = self.client.get(CALLS, {'status': 'cancelled'}).json()['results']
        self.assertEqual([c['id'] for c in cancelled], [first])

        self.sign_in(self.bob)
        self.assertEqual(self.client.get(CALLS, {'direction': 'incoming'}).json()['results'][0]['id'], first)
        self.assertEqual(self.client.get(CALLS, {'direction': 'outgoing'}).json()['results'], [])

        self.assertEqual(self.client.get(CALLS, {'status': 'bogus'}).status_code, 400)
        self.assertEqual(self.client.get(CALLS, {'direction': 'sideways'}).status_code, 400)

    def test_user_can_call_again_after_a_call_finishes(self):
        first = self.start_call(self.bob)
        self.action(first, 'end')
        self.start_call(self.bob)
