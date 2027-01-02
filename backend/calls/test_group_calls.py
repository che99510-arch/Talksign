from datetime import timedelta
from unittest import mock

from django.conf import settings
from django.test import override_settings
from django.utils import timezone

from accounts.models import User
from chat.models import Conversation, Participant
from common.testing import BridgeTestCase

from .models import CallLog, GroupCall, GroupCallParticipant, user_on_call

PASSWORD = 'Sign-language-2026!'
GROUP_CALLS = '/api/calls/group/'
CALLS = '/api/calls/'
LIVEKIT = {'LIVEKIT_URL': 'wss://media.example.test', 'LIVEKIT_API_KEY': 'key', 'LIVEKIT_API_SECRET': 'secret'}


class GroupCallFixtures(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.make_user('alice')
        self.bob = self.make_user('bob')
        self.dave = self.make_user('dave')
        self.erin = self.make_user('erin')
        self.group = self.make_group([self.alice, self.bob, self.dave])
        self.sign_in(self.alice)

    def make_user(self, username):
        user = User.objects.create_user(email=f'{username}@example.com', password=PASSWORD)
        user.profile.discoverable = True
        user.profile.save()
        return user

    def make_group(self, members):
        conversation = Conversation.objects.create(kind=Conversation.Kind.GROUP, title='Crew')
        for user in members:
            Participant.objects.create(conversation=conversation, user=user)
        return conversation

    def start(self, conversation=None):
        return self.client.post(GROUP_CALLS, {'conversation_id': (conversation or self.group).pk}, format='json')

    def start_live_call(self):
        res = self.start()
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['id']

    def act(self, call_id, name):
        return self.client.post(f'{GROUP_CALLS}{call_id}/{name}/')

class GroupCallTests(GroupCallFixtures):
    def test_a_member_starts_a_call_and_everyone_else_is_rung(self):
        with mock.patch('calls.views.publish_user') as publish, mock.patch('calls.views.notify_users') as push:
            res = self.start()
        self.assertEqual(res.status_code, 201, res.content)
        body = res.json()
        self.assertEqual(body['status'], 'active')
        self.assertEqual([p['id'] for p in body['participants']], [self.alice.pk])
        rung = {c.args[0] for c in publish.call_args_list if c.args[1] == 'group_call.ringing'}
        self.assertEqual(rung, {self.bob.pk, self.dave.pk})
        self.assertEqual(
            {c.args[0] for c in publish.call_args_list if c.args[1] == 'group_call.updated'},
            {self.alice.pk, self.bob.pk, self.dave.pk},
        )
        push.assert_called_once()
        self.assertEqual(sorted(push.call_args.args[0]), sorted([self.bob.pk, self.dave.pk]))

    def test_starting_again_returns_the_live_call(self):
        call_id = self.start_live_call()
        self.sign_in(self.bob)
        res = self.start()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['id'], call_id)

    def test_non_members_cannot_start_or_see_a_call(self):
        call_id = self.start_live_call()
        self.sign_in(self.erin)
        self.assertEqual(self.start().status_code, 404)
        self.assertEqual(self.client.get(f'{GROUP_CALLS}{call_id}/').status_code, 404)
        self.assertEqual(self.client.get(GROUP_CALLS).json()['results'], [])

    def test_direct_chats_cannot_host_group_calls(self):
        direct = Conversation.objects.create(kind=Conversation.Kind.DIRECT)
        Participant.objects.create(conversation=direct, user=self.alice)
        Participant.objects.create(conversation=direct, user=self.bob)
        res = self.start(direct)
        self.assertEqual(res.status_code, 400)

    def test_joining_adds_a_seat_and_the_call_ends_when_the_last_person_leaves(self):
        call_id = self.start_live_call()
        self.sign_in(self.bob)
        self.assertEqual(len(self.act(call_id, 'join').json()['participants']), 2)
        self.sign_in(self.alice)
        res = self.act(call_id, 'leave')
        self.assertEqual(res.json()['status'], 'active')
        self.sign_in(self.bob)
        res = self.act(call_id, 'leave')
        self.assertEqual(res.json()['status'], 'ended')
        self.assertIsNotNone(GroupCall.objects.get(pk=call_id).ended_at)

    def test_ended_calls_cannot_be_joined(self):
        call_id = self.start_live_call()
        self.act(call_id, 'leave')
        self.sign_in(self.bob)
        res = self.act(call_id, 'join')
        self.assertEqual(res.status_code, 409)

    def test_leaving_a_call_you_are_not_on_is_refused(self):
        call_id = self.start_live_call()
        self.sign_in(self.bob)
        self.assertEqual(self.act(call_id, 'leave').status_code, 409)

    def test_a_rejoin_after_leaving_takes_the_seat_back(self):
        call_id = self.start_live_call()
        self.sign_in(self.bob)
        self.act(call_id, 'join')
        self.act(call_id, 'leave')
        self.assertEqual(self.act(call_id, 'join').status_code, 200)
        self.assertEqual(GroupCall.objects.get(pk=call_id).participants.filter(user=self.bob).count(), 1)

    def test_eight_people_fit_and_the_ninth_is_turned_away(self):
        extra = [self.make_user(f'u{i}') for i in range(7)]
        big = self.make_group([self.alice, *extra, self.erin])
        call_id = self.start_live_call_in(big)
        for user in extra:
            self.sign_in(user)
            self.assertEqual(self.act(call_id, 'join').status_code, 200)
        self.sign_in(self.erin)
        res = self.act(call_id, 'join')
        self.assertEqual(res.status_code, 409, res.content)
        self.assertEqual(res.json()['detail'], 'This group call is full.')

    def start_live_call_in(self, conversation):
        res = self.start(conversation)
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['id']

    def test_someone_on_a_one_to_one_call_cannot_join_or_start_a_group_call(self):
        call_id = self.start_live_call()
        CallLog.objects.create(caller=self.dave, callee=self.bob, status=CallLog.Status.ACTIVE)
        self.sign_in(self.bob)
        self.assertEqual(self.act(call_id, 'join').status_code, 409)
        self.assertEqual(self.start().status_code, 200)
        other = self.make_group([self.bob, self.erin])
        self.assertEqual(self.start(other).status_code, 409)

    def test_a_one_to_one_call_is_refused_while_someone_is_in_a_group_call(self):
        self.start_live_call()
        res = self.client.post(CALLS, {'callee_id': self.bob.pk}, format='json')
        self.assertEqual(res.status_code, 409)

    def test_media_needs_a_live_seat(self):
        call_id = self.start_live_call()
        self.sign_in(self.dave)
        self.assertEqual(self.client.post(f'{GROUP_CALLS}{call_id}/media-token/').status_code, 409)

    @override_settings(**LIVEKIT)
    def test_a_participant_gets_a_token_for_the_group_room(self):
        call_id = self.start_live_call()
        res = self.client.post(f'{GROUP_CALLS}{call_id}/media-token/')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['room'], f'group-call-{call_id}')

    def test_list_shows_only_live_calls_in_my_groups(self):
        call_id = self.start_live_call()
        self.sign_in(self.bob)
        self.assertEqual([c['id'] for c in self.client.get(GROUP_CALLS).json()['results']], [call_id])
        self.act(call_id, 'leave')
        self.sign_in(self.alice)
        self.act(call_id, 'leave')
        self.assertEqual(self.client.get(GROUP_CALLS).json()['results'], [])

    def test_updates_are_published_to_members(self):
        call_id = self.start_live_call()
        with mock.patch('calls.views.publish_user') as publish:
            self.sign_in(self.bob)
            self.act(call_id, 'join')
        published = {c.args[0] for c in publish.call_args_list}
        self.assertEqual(published, {self.alice.pk, self.bob.pk, self.dave.pk})
        payload = publish.call_args_list[0].args[2]
        self.assertEqual(payload['id'], call_id)
        self.assertEqual({p['id'] for p in payload['participants']}, {self.alice.pk, self.bob.pk})


class GroupCallAloneTests(GroupCallFixtures):
    def ring_timeout(self, after):
        return after + timedelta(seconds=settings.GROUP_CALL_ALONE_SECONDS + 1)

    def test_starter_alone_past_the_timeout_ends_the_call(self):
        call_id = self.start_live_call()
        call = GroupCall.objects.get(pk=call_id)
        ended = GroupCall.expire_alone(now=self.ring_timeout(call.created_at))
        self.assertEqual([c.pk for c in ended], [call_id])
        call.refresh_from_db()
        self.assertEqual(call.status, GroupCall.Status.ENDED)
        self.assertFalse(user_on_call(self.alice))

    def test_a_call_with_someone_in_it_is_kept(self):
        call_id = self.start_live_call()
        self.sign_in(self.bob)
        self.assertEqual(self.act(call_id, 'join').status_code, 200)
        self.assertEqual(GroupCall.expire_alone(now=self.ring_timeout(timezone.now())), [])
        self.assertEqual(GroupCall.objects.get(pk=call_id).status, GroupCall.Status.ACTIVE)

    def test_the_alone_clock_restarts_when_the_others_leave(self):
        call_id = self.start_live_call()
        self.sign_in(self.bob)
        self.act(call_id, 'join')
        self.act(call_id, 'leave')
        left_at = GroupCallParticipant.objects.get(call_id=call_id, user=self.bob).left_at
        self.assertEqual(GroupCall.expire_alone(now=left_at + timedelta(seconds=settings.GROUP_CALL_ALONE_SECONDS - 1)), [])
        self.assertEqual(len(GroupCall.expire_alone(now=self.ring_timeout(left_at))), 1)

    def test_a_call_ended_by_the_sweep_frees_the_starter(self):
        call_id = self.start_live_call()
        GroupCall.expire_alone(now=self.ring_timeout(timezone.now()))
        self.assertFalse(user_on_call(self.alice))
        self.assertNotEqual(self.start_live_call(), call_id)


class GroupCallSweeperTests(GroupCallFixtures):
    def test_sweeper_ends_a_call_the_starter_has_been_alone_in_too_long(self):
        from django.core.management import call_command

        call_id = self.start_live_call()
        aged = timezone.now() - timedelta(seconds=settings.GROUP_CALL_ALONE_SECONDS + 1)
        GroupCallParticipant.objects.filter(call_id=call_id).update(joined_at=aged)
        with override_settings(REDIS_URL='redis://127.0.0.1:6379/0'):
            call_command('expire_calls', '--once')
        self.assertEqual(GroupCall.objects.get(pk=call_id).status, GroupCall.Status.ENDED)
        self.assertFalse(user_on_call(self.alice))
