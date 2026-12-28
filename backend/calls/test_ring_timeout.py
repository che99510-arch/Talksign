from datetime import timedelta

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from django.utils import timezone

from accounts.models import User
from common.testing import BridgeTestCase

from .models import CallLog

CALLS = '/api/calls/'
PASSWORD = 'Sign-language-2026!'


class RingTimeoutTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.make_user('alice')
        self.bob = self.make_user('bob')
        self.sign_in(self.alice)

    def make_user(self, username):
        user = User.objects.create_user(email=f'{username}@example.com', password=PASSWORD)
        user.profile.discoverable = True
        user.profile.save()
        return user

    def start_call(self):
        res = self.client.post(CALLS, {'callee_id': self.bob.pk}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['id']

    def age(self, call_id, seconds):
        CallLog.objects.filter(pk=call_id).update(created_at=timezone.now() - timedelta(seconds=seconds))

    def test_unanswered_call_becomes_missed_for_both_sides(self):
        call_id = self.start_call()
        self.age(call_id, 46)
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').json()['status'], 'missed')
        self.sign_in(self.bob)
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').json()['status'], 'missed')

    def test_call_inside_timeout_keeps_ringing(self):
        call_id = self.start_call()
        self.age(call_id, 30)
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').json()['status'], 'ringing')

    def test_expired_ringing_call_no_longer_blocks_new_calls(self):
        call_id = self.start_call()
        self.age(call_id, 46)
        res = self.client.post(CALLS, {'callee_id': self.bob.pk}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(CallLog.objects.get(pk=call_id).status, CallLog.Status.MISSED)

    def test_fresh_ringing_call_still_blocks_new_calls(self):
        self.start_call()
        res = self.client.post(CALLS, {'callee_id': self.bob.pk}, format='json')
        self.assertEqual(res.status_code, 409)

    def test_answer_after_timeout_is_rejected(self):
        call_id = self.start_call()
        self.age(call_id, 46)
        self.sign_in(self.bob)
        res = self.client.post(f'{CALLS}{call_id}/answer/')
        self.assertEqual(res.status_code, 409)
        self.assertEqual(CallLog.objects.get(pk=call_id).status, CallLog.Status.MISSED)

    @override_settings(CALL_RING_TIMEOUT_SECONDS=60)
    def test_timeout_is_configurable(self):
        call_id = self.start_call()
        self.age(call_id, 50)
        self.assertEqual(self.client.get(f'{CALLS}{call_id}/').json()['status'], 'ringing')

    def test_sweep_marks_unanswered_call_missed_without_an_api_request(self):
        call_id = self.start_call()
        self.age(call_id, 46)
        with override_settings(REDIS_URL='redis://127.0.0.1:6379/0'):
            call_command('expire_calls', '--once')
        self.assertEqual(CallLog.objects.get(pk=call_id).status, CallLog.Status.MISSED)

    def test_sweeper_refuses_to_run_without_redis(self):
        with override_settings(REDIS_URL=''):
            with self.assertRaises(CommandError):
                call_command('expire_calls', '--once')
