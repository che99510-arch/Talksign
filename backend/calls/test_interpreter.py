from unittest import mock

from django.utils import timezone

from accounts.models import User
from common.testing import BridgeTestCase

from .models import CallActionRejected, CallLog, InterpreterRequest

PASSWORD = 'Interpreter-test-2026!'


class InterpreterRequestTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.ada = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.ben = User.objects.create_user(email='ben@example.com', password=PASSWORD)
        self.eve = User.objects.create_user(email='eve@example.com', password=PASSWORD)
        self.call = CallLog.objects.create(
            caller=self.ada,
            callee=self.ben,
            status=CallLog.Status.ACTIVE,
            answered_at=timezone.now(),
        )
        self.url = f'/api/calls/{self.call.pk}/interpreter/'

    def action(self, request_id, name):
        return f'/api/calls/interpreter/{request_id}/{name}/'

    def request_as(self, user):
        self.sign_in(user)
        return self.client.post(self.url)

    def test_request_waits_for_the_other_person_to_agree(self):
        res = self.request_as(self.ada)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['status'], 'awaiting_consent')

    def test_only_one_open_request_per_call(self):
        self.request_as(self.ada)
        self.assertEqual(self.request_as(self.ben).status_code, 409)

    def test_requester_cannot_agree_for_the_other_person(self):
        pending = self.request_as(self.ada).json()
        self.sign_in(self.ada)
        res = self.client.post(self.action(pending['id'], 'accept'))
        self.assertEqual(res.status_code, 403)
        self.assertEqual(InterpreterRequest.objects.get().status, 'awaiting_consent')

    def test_other_person_agreeing_queues_the_request(self):
        pending = self.request_as(self.ada).json()
        self.sign_in(self.ben)
        res = self.client.post(self.action(pending['id'], 'accept'))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['status'], 'queued')
        self.assertIsNotNone(res.json()['responded_at'])

    def test_declining_closes_the_request_and_allows_a_new_one(self):
        pending = self.request_as(self.ada).json()
        self.sign_in(self.ben)
        self.assertEqual(self.client.post(self.action(pending['id'], 'decline')).json()['status'], 'declined')
        self.assertEqual(self.request_as(self.ada).status_code, 201)

    def test_outsiders_cannot_see_or_request_for_the_call(self):
        self.sign_in(self.eve)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(self.client.post(self.url).status_code, 404)

    def test_requester_can_cancel_while_waiting(self):
        pending = self.request_as(self.ada).json()
        self.sign_in(self.ada)
        res = self.client.post(self.action(pending['id'], 'close'))
        self.assertEqual(res.json()['status'], 'cancelled')

    def test_ending_the_call_cancels_unsettled_and_closes_connected_requests(self):
        waiting = InterpreterRequest.request_for(self.call, self.ada)
        self.sign_in(self.ada)
        self.client.post(f'/api/calls/{self.call.pk}/end/')
        waiting.refresh_from_db()
        self.assertEqual(waiting.status, 'cancelled')

        self.call.status = CallLog.Status.ACTIVE
        self.call.ended_at = None
        self.call.save(update_fields=['status', 'ended_at'])
        connected = InterpreterRequest.request_for(self.call, self.ada)
        connected.accept(self.ben)
        connected.mark_connected()
        self.call.end(self.ada)
        connected.refresh_from_db()
        self.assertEqual(connected.status, 'closed')

    def test_only_a_queued_request_can_be_connected(self):
        waiting = InterpreterRequest.request_for(self.call, self.ada)
        with self.assertRaises(CallActionRejected):
            waiting.mark_connected()

    def test_requests_are_refused_for_calls_that_are_not_active(self):
        self.call.status = CallLog.Status.RINGING
        self.call.save(update_fields=['status'])
        self.assertEqual(self.request_as(self.ada).status_code, 409)

    def test_latest_request_is_returned_and_none_when_absent(self):
        self.sign_in(self.ada)
        self.assertIsNone(self.client.get(self.url).json()['request'])
        self.request_as(self.ada)
        self.assertEqual(self.client.get(self.url).json()['request']['status'], 'awaiting_consent')

    def test_request_notifies_the_other_person(self):
        with mock.patch('calls.interpreter.notify_users') as notify:
            self.request_as(self.ada)
        notify.assert_called_once()
        self.assertEqual(list(notify.call_args.args[0]), [self.ben.pk])
