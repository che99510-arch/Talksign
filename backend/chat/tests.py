import io
from datetime import timedelta
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from django.utils import timezone
from PIL import Image

from accounts.models import User
from common.testing import M4A_BYTES, MP4_BYTES, BridgeTestCase

from .expiry import expire_due_messages
from .models import Conversation, Message, Participant

CONVERSATIONS = '/api/chat/conversations/'
PASSWORD = 'Sign-language-2026!'


def messages_url(conversation_id):
    return f'/api/chat/conversations/{conversation_id}/messages/'


class ChatTestBase(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.make_user('alice')
        self.bob = self.make_user('bob')
        self.dave = self.make_user('dave')
        self.carol = self.make_user('carol', discoverable=False)
        self.sign_in(self.alice)

    def make_user(self, username, discoverable=True):
        user = User.objects.create_user(email=f'{username}@example.com', password=PASSWORD)
        profile = user.profile
        profile.username = username
        profile.discoverable = discoverable
        profile.save()
        return user

    def direct_with(self, peer):
        res = self.client.post(CONVERSATIONS, {'kind': 'direct', 'user_id': peer.pk}, format='json')
        self.assertIn(res.status_code, (200, 201))
        return res.json()['id']

    def send_text(self, conversation_id, body):
        res = self.client.post(messages_url(conversation_id), {'kind': 'text', 'body': body}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def send_media(self, conversation_id, kind, data, name, duration_ms=4000, **extra):
        payload = {'kind': kind, 'file': SimpleUploadedFile(name, data), 'duration_ms': duration_ms, **extra}
        return self.client.post(messages_url(conversation_id), payload, format='multipart')


class ConversationTests(ChatTestBase):
    def test_direct_conversation_is_created_once(self):
        first = self.client.post(CONVERSATIONS, {'kind': 'direct', 'user_id': self.bob.pk}, format='json')
        self.assertEqual(first.status_code, 201)
        second = self.client.post(CONVERSATIONS, {'kind': 'direct', 'user_id': self.bob.pk}, format='json')
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.json()['id'], second.json()['id'])
        self.assertEqual(Conversation.objects.filter(kind='direct').count(), 1)
        self.assertEqual(Participant.objects.filter(conversation_id=first.json()['id']).count(), 2)

    def test_direct_requires_discoverable_peer_and_not_self(self):
        hidden = self.client.post(CONVERSATIONS, {'kind': 'direct', 'user_id': self.carol.pk}, format='json')
        self.assertEqual(hidden.status_code, 400)
        self.assertEqual(
            self.client.post(CONVERSATIONS, {'kind': 'direct', 'user_id': self.alice.pk}, format='json').status_code,
            400,
        )

    def test_group_needs_title_and_discoverable_distinct_members(self):
        base = {'kind': 'group', 'title': 'Study group'}
        self.assertEqual(
            self.client.post(CONVERSATIONS, {**base, 'user_ids': [self.bob.pk, self.carol.pk]}, format='json').status_code,
            400,
        )
        self.assertEqual(
            self.client.post(CONVERSATIONS, {**base, 'user_ids': [self.bob.pk, self.bob.pk]}, format='json').status_code,
            400,
        )
        self.assertEqual(
            self.client.post(CONVERSATIONS, {**base, 'user_ids': [self.bob.pk]}, format='json').status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                CONVERSATIONS, {'kind': 'group', 'title': '  ', 'user_ids': [self.bob.pk, self.dave.pk]}, format='json'
            ).status_code,
            400,
        )

        res = self.client.post(CONVERSATIONS, {**base, 'user_ids': [self.bob.pk, self.dave.pk]}, format='json')
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body['kind'], 'group')
        self.assertEqual(sorted(p['id'] for p in body['participants']), sorted([self.bob.pk, self.dave.pk]))

    def test_list_reports_unread_counts_and_last_message(self):
        conversation_id = self.direct_with(self.bob)
        self.send_text(conversation_id, 'Mine one')

        self.sign_in(self.bob)
        self.send_text(conversation_id, 'Hi Alice')
        self.send_text(conversation_id, 'Are you there?')

        self.sign_in(self.alice)
        item = self.client.get(CONVERSATIONS).json()['results'][0]
        self.assertEqual(item['unread_count'], 2)
        self.assertEqual(item['last_message']['body'], 'Are you there?')
        self.assertFalse(item['last_message']['mine'])

        read = self.client.post(f'{CONVERSATIONS}{conversation_id}/read/')
        self.assertEqual(read.status_code, 200)
        item = self.client.get(CONVERSATIONS).json()['results'][0]
        self.assertEqual(item['unread_count'], 0)

    def test_read_marker_never_moves_backwards(self):
        conversation_id = self.direct_with(self.bob)
        self.sign_in(self.bob)
        self.send_text(conversation_id, 'one')
        self.sign_in(self.alice)
        self.client.post(f'{CONVERSATIONS}{conversation_id}/read/')
        newest = Message.objects.filter(conversation_id=conversation_id).latest('id')
        Participant.objects.filter(conversation_id=conversation_id, user=self.alice).update(last_read_id=newest.pk + 50)
        self.client.post(f'{CONVERSATIONS}{conversation_id}/read/')
        participant = Participant.objects.get(conversation_id=conversation_id, user=self.alice)
        self.assertEqual(participant.last_read_id, newest.pk + 50)


class MessageTests(ChatTestBase):
    def test_non_members_cannot_read_or_send(self):
        conversation_id = self.direct_with(self.bob)
        self.sign_in(self.carol)
        self.assertEqual(self.client.get(messages_url(conversation_id)).status_code, 404)
        res = self.client.post(messages_url(conversation_id), {'kind': 'text', 'body': 'hi'}, format='json')
        self.assertEqual(res.status_code, 404)

    def test_cursor_pagination_returns_newest_first(self):
        conversation_id = self.direct_with(self.bob)
        ids = [self.send_text(conversation_id, f'message {n}')['id'] for n in range(5)]

        first = self.client.get(messages_url(conversation_id), {'limit': 2}).json()
        self.assertEqual([m['id'] for m in first['results']], [ids[4], ids[3]])
        self.assertIsNotNone(first['next_before'])

        second = self.client.get(messages_url(conversation_id), {'limit': 2, 'before': first['next_before']}).json()
        self.assertEqual([m['id'] for m in second['results']], [ids[2], ids[1]])

        last = self.client.get(messages_url(conversation_id), {'limit': 2, 'before': second['next_before']}).json()
        self.assertEqual([m['id'] for m in last['results']], [ids[0]])
        self.assertIsNone(last['next_before'])

    def test_limit_must_be_a_number(self):
        conversation_id = self.direct_with(self.bob)
        self.assertEqual(self.client.get(messages_url(conversation_id), {'limit': 'many'}).status_code, 400)

    def test_text_validation(self):
        conversation_id = self.direct_with(self.bob)
        url = messages_url(conversation_id)
        self.assertEqual(self.client.post(url, {'kind': 'text', 'body': '   '}, format='json').status_code, 400)
        self.assertEqual(
            self.client.post(url, {'kind': 'text', 'body': 'x' * 2001}, format='json').status_code,
            400,
        )
        self.assertEqual(
            self.client.post(url, {'kind': 'aac_speech', 'body': 'I need water'}, format='json').status_code,
            201,
        )

    def test_sign_video_accepts_mp4_and_rejects_other_files(self):
        conversation_id = self.direct_with(self.bob)
        res = self.send_media(conversation_id, 'sign_video', MP4_BYTES, 'clip.mp4')
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body['mime_type'], 'video/mp4')
        self.assertTrue(body['media_url'].endswith(f"/api/chat/messages/{body['id']}/media/"))
        self.assertEqual(body['duration_ms'], 4000)

        self.assertEqual(
            self.send_media(conversation_id, 'sign_video', b'<html>', 'clip.mp4').status_code,
            400,
        )
        self.assertEqual(
            self.send_media(conversation_id, 'sign_video', MP4_BYTES, 'clip.mp4', duration_ms=61_000).status_code,
            400,
        )
        missing_duration = self.client.post(
            messages_url(conversation_id),
            {'kind': 'sign_video', 'file': SimpleUploadedFile('clip.mp4', MP4_BYTES)},
            format='multipart',
        )
        self.assertEqual(missing_duration.status_code, 400)

    def test_voice_note_accepts_audio_and_rejects_images(self):
        conversation_id = self.direct_with(self.bob)
        res = self.send_media(conversation_id, 'voice_note', M4A_BYTES, 'note.m4a', duration_ms=12_000)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['mime_type'], 'audio/mp4')
        self.assertEqual(
            self.send_media(conversation_id, 'voice_note', b'\x89PNG\r\n\x1a\n' + b'0' * 40, 'a.png').status_code,
            400,
        )

    def test_media_kinds_need_a_file_and_text_kinds_cannot_carry_one(self):
        conversation_id = self.direct_with(self.bob)
        self.assertEqual(
            self.client.post(messages_url(conversation_id), {'kind': 'voice_note', 'duration_ms': 1000}, format='multipart').status_code,
            400,
        )
        res = self.client.post(
            messages_url(conversation_id),
            {'kind': 'text', 'body': 'hi', 'file': SimpleUploadedFile('a.mp4', MP4_BYTES)},
            format='multipart',
        )
        self.assertEqual(res.status_code, 400)

    def test_media_download_is_limited_to_participants(self):
        conversation_id = self.direct_with(self.bob)
        message = self.send_media(conversation_id, 'sign_video', MP4_BYTES, 'clip.mp4').json()
        path = f"/api/chat/messages/{message['id']}/media/"

        res = self.client.get(path)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Type'], 'video/mp4')
        self.assertEqual(b''.join(res.streaming_content), MP4_BYTES)

        self.sign_in(self.bob)
        self.assertEqual(self.client.get(path).status_code, 200)

        self.sign_in(self.carol)
        self.assertEqual(self.client.get(path).status_code, 404)

        self.client.credentials()
        self.assertEqual(self.client.get(path).status_code, 401)

    def test_only_the_sender_can_delete_and_the_file_is_removed(self):
        conversation_id = self.direct_with(self.bob)
        message = self.send_media(conversation_id, 'sign_video', MP4_BYTES, 'clip.mp4').json()
        stored = Message.objects.get(pk=message['id']).media
        storage, name = stored.storage, stored.name
        self.assertTrue(storage.exists(name))
        path = f"/api/chat/messages/{message['id']}/"

        self.sign_in(self.bob)
        self.assertEqual(self.client.delete(path).status_code, 403)
        self.assertTrue(storage.exists(name))

        self.sign_in(self.alice)
        self.assertEqual(self.client.delete(path).status_code, 204)
        self.assertFalse(storage.exists(name))
        self.assertFalse(Message.objects.filter(pk=message['id']).exists())

    def test_deleting_an_account_removes_their_sent_media(self):
        conversation_id = self.direct_with(self.bob)
        self.sign_in(self.bob)
        message = self.send_media(conversation_id, 'voice_note', M4A_BYTES, 'note.m4a', duration_ms=3000).json()
        stored = Message.objects.get(pk=message['id']).media
        storage, name = stored.storage, stored.name

        self.bob.delete()
        self.assertFalse(storage.exists(name))
        self.assertFalse(Message.objects.filter(pk=message['id']).exists())
        self.assertTrue(Conversation.objects.filter(pk=conversation_id).exists())


class MessageSearchTests(ChatTestBase):
    def search_url(self, conversation_id):
        return f'/api/chat/conversations/{conversation_id}/messages/search/'

    def test_finds_text_and_quick_phrases_newest_first(self):
        conversation_id = self.direct_with(self.bob)
        first = self.send_text(conversation_id, 'Lunch at noon?')['id']
        self.send_text(conversation_id, 'Breakfast was late')
        phrase = self.client.post(
            messages_url(conversation_id), {'kind': 'aac_speech', 'body': 'Lunch, please'}, format='json'
        ).json()['id']

        results = self.client.get(self.search_url(conversation_id), {'q': 'LUNCH'}).json()['results']
        self.assertEqual([m['id'] for m in results], [phrase, first])

    def test_skips_media_even_when_its_caption_matches(self):
        conversation_id = self.direct_with(self.bob)
        self.send_media(conversation_id, 'sign_video', MP4_BYTES, 'clip.mp4', body='lunch clip')
        results = self.client.get(self.search_url(conversation_id), {'q': 'lunch'}).json()['results']
        self.assertEqual(results, [])

    def test_query_is_required(self):
        conversation_id = self.direct_with(self.bob)
        self.assertEqual(self.client.get(self.search_url(conversation_id)).status_code, 400)
        self.assertEqual(self.client.get(self.search_url(conversation_id), {'q': '   '}).status_code, 400)

    def test_non_members_cannot_search(self):
        conversation_id = self.direct_with(self.bob)
        self.send_text(conversation_id, 'secret plans')
        self.sign_in(self.carol)
        self.assertEqual(self.client.get(self.search_url(conversation_id), {'q': 'secret'}).status_code, 404)


class GroupMemberTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        res = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        self.group_id = res.json()['id']

    def url(self, suffix=''):
        return f'{CONVERSATIONS}{self.group_id}/{suffix}'

    def member_url(self, user, suffix=''):
        return self.url(f'members/{user.pk}/{suffix}')

    def member_ids(self):
        return {m['id'] for m in self.client.get(self.url()).json()['members']}

    def admin_ids(self):
        return {m['id'] for m in self.client.get(self.url()).json()['members'] if m['is_admin']}

    def system_bodies(self):
        return list(
            Message.objects.filter(conversation_id=self.group_id, kind=Message.Kind.SYSTEM)
            .order_by('id').values_list('body', flat=True)
        )

    def promote(self, user):
        self.assertEqual(self.client.put(self.member_url(user, 'admin/')).status_code, 200)

    def test_members_show_who_is_the_admin(self):
        res = self.client.get(self.url())
        admins = {m['id']: m['is_admin'] for m in res.json()['members']}
        self.assertEqual(admins, {self.alice.pk: True, self.bob.pk: False, self.dave.pk: False})

    def test_non_member_cannot_read_the_group(self):
        self.sign_in(self.carol)
        self.assertEqual(self.client.get(self.url()).status_code, 404)

    def test_any_admin_can_promote_and_only_admins_can_remove_members(self):
        self.sign_in(self.bob)
        self.assertEqual(self.client.delete(self.member_url(self.dave)).status_code, 403)
        self.sign_in(self.alice)
        self.promote(self.bob)
        self.sign_in(self.bob)
        self.assertEqual(self.client.delete(self.member_url(self.dave)).status_code, 204)
        self.assertEqual(self.member_ids(), {self.alice.pk, self.bob.pk})

    def test_removing_a_member_posts_a_system_message(self):
        self.assertEqual(self.client.delete(self.member_url(self.dave)).status_code, 204)
        self.assertEqual(self.system_bodies()[-1], 'alice removed dave')

    def test_the_creator_cannot_be_removed_or_dismissed(self):
        self.promote(self.bob)
        self.sign_in(self.bob)
        self.assertEqual(self.client.delete(self.member_url(self.alice)).status_code, 403)
        self.assertEqual(self.client.delete(self.member_url(self.alice, 'admin/')).status_code, 403)
        self.assertIn(self.alice.pk, self.admin_ids())

    def test_an_admin_must_be_dismissed_before_removal(self):
        self.promote(self.bob)
        self.assertEqual(self.client.delete(self.member_url(self.bob)).status_code, 403)
        self.assertEqual(self.client.delete(self.member_url(self.bob, 'admin/')).status_code, 200)
        self.assertEqual(self.client.delete(self.member_url(self.bob)).status_code, 204)

    def test_promote_and_dismiss_post_system_messages(self):
        self.promote(self.dave)
        self.assertEqual(self.client.delete(self.member_url(self.dave, 'admin/')).status_code, 200)
        self.assertEqual(
            self.system_bodies()[-2:],
            ['alice made dave an admin', 'alice dismissed dave as admin'],
        )

    def test_hidden_people_are_rejected_and_existing_members_ignored(self):
        hidden = self.client.post(self.url('members/'), {'user_ids': [self.carol.pk]}, format='json')
        self.assertEqual(hidden.status_code, 400)
        again = self.client.post(self.url('members/'), {'user_ids': [self.dave.pk]}, format='json')
        self.assertEqual(again.status_code, 200)
        self.assertEqual(Participant.objects.filter(conversation_id=self.group_id).count(), 3)

    def test_direct_conversations_have_no_members_to_manage(self):
        direct = self.direct_with(self.bob)
        res = self.client.post(f'{CONVERSATIONS}{direct}/members/', {'user_ids': [self.dave.pk]}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_group_size_is_capped_at_the_documented_limit(self):
        with mock.patch('chat.groups.GROUP_MAX_MEMBERS', 4):
            erin = self.make_user('erin')
            frank = self.make_user('frank')
            ok = self.client.post(self.url('members/'), {'user_ids': [erin.pk]}, format='json')
            self.assertEqual(ok.status_code, 200)
            full = self.client.post(self.url('members/'), {'user_ids': [frank.pk]}, format='json')
            self.assertEqual(full.status_code, 400)
            self.assertIn('at most 4 members', full.json()['detail'])
        self.assertEqual(Participant.objects.filter(conversation_id=self.group_id).count(), 4)

    def test_member_can_leave_and_the_group_continues(self):
        self.sign_in(self.bob)
        self.assertEqual(self.client.delete(self.member_url(self.bob)).status_code, 204)
        self.assertEqual(self.client.get(self.url()).status_code, 404)
        self.sign_in(self.alice)
        self.assertEqual(self.member_ids(), {self.alice.pk, self.dave.pk})
        self.assertEqual(self.system_bodies()[-1], 'bob left')

    def test_when_the_last_admin_leaves_a_random_member_becomes_admin(self):
        self.assertEqual(self.client.delete(self.member_url(self.alice)).status_code, 204)
        group = Conversation.objects.get(pk=self.group_id)
        self.assertIsNone(group.created_by)
        admins = set(group.participants.filter(is_admin=True).values_list('user_id', flat=True))
        self.assertEqual(len(admins), 1)
        self.assertTrue(admins <= {self.bob.pk, self.dave.pk})

    def test_the_group_is_deleted_when_its_last_member_leaves(self):
        for user in (self.alice, self.bob, self.dave):
            self.sign_in(user)
            self.assertEqual(self.client.delete(self.member_url(user)).status_code, 204)
        self.assertFalse(Conversation.objects.filter(pk=self.group_id).exists())

    def test_removed_member_no_longer_sees_the_group(self):
        self.client.delete(self.member_url(self.dave))
        self.sign_in(self.dave)
        self.assertEqual(self.client.get(self.url()).status_code, 404)
        listed = self.client.get(CONVERSATIONS).json()['results']
        self.assertNotIn(self.group_id, [c['id'] for c in listed])

    def test_group_info_can_be_edited_by_members_unless_restricted(self):
        self.sign_in(self.bob)
        res = self.client.patch(self.url(), {'title': '  Crew  ', 'description': 'Weekly sync'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['title'], 'Crew')
        self.assertEqual(res.json()['description'], 'Weekly sync')
        self.assertIn('bob changed the group name to "Crew"', self.system_bodies())

        self.sign_in(self.alice)
        self.client.patch(self.url(), {'edit_info_admins_only': True}, format='json')
        self.sign_in(self.bob)
        self.assertEqual(self.client.patch(self.url(), {'title': 'Nope'}, format='json').status_code, 403)

    def test_only_admins_change_settings_and_titles_are_validated(self):
        self.sign_in(self.bob)
        self.assertEqual(self.client.patch(self.url(), {'send_admins_only': True}, format='json').status_code, 403)
        self.assertEqual(self.client.patch(self.url(), {'title': '   '}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(self.url(), {'title': 'x' * 101}, format='json').status_code, 400)

    def test_send_admins_only_blocks_members_from_posting(self):
        self.sign_in(self.alice)
        self.client.patch(self.url(), {'send_admins_only': True}, format='json')
        self.sign_in(self.bob)
        blocked = self.client.post(messages_url(self.group_id), {'kind': 'text', 'body': 'hi'}, format='json')
        self.assertEqual(blocked.status_code, 403)
        self.sign_in(self.alice)
        self.send_text(self.group_id, 'announcement')

    def test_add_admins_only_blocks_member_additions(self):
        self.sign_in(self.alice)
        self.client.patch(self.url(), {'add_admins_only': True}, format='json')
        erin = self.make_user('erin')
        self.sign_in(self.bob)
        res = self.client.post(self.url('members/'), {'user_ids': [erin.pk]}, format='json')
        self.assertEqual(res.status_code, 403)

    def test_approval_queues_member_additions_until_an_admin_approves(self):
        self.sign_in(self.alice)
        self.client.patch(self.url(), {'approve_new_members': True}, format='json')
        erin = self.make_user('erin')
        self.sign_in(self.bob)
        res = self.client.post(self.url('members/'), {'user_ids': [erin.pk]}, format='json')
        self.assertEqual(res.json()['requested'], 1)
        self.assertNotIn(erin.pk, self.member_ids())

        self.assertEqual(self.client.get(self.url('requests/')).status_code, 403)
        self.sign_in(self.alice)
        listed = self.client.get(self.url('requests/')).json()['results']
        self.assertEqual([r['user']['id'] for r in listed], [erin.pk])
        self.assertEqual(self.client.post(self.url(f'requests/{erin.pk}/approve/')).status_code, 200)
        self.assertIn(erin.pk, self.member_ids())
        self.assertEqual(self.client.get(self.url('requests/')).json()['results'], [])

    def test_admins_can_deny_a_request(self):
        self.sign_in(self.alice)
        self.client.patch(self.url(), {'approve_new_members': True}, format='json')
        erin = self.make_user('erin')
        self.sign_in(self.bob)
        self.client.post(self.url('members/'), {'user_ids': [erin.pk]}, format='json')
        self.sign_in(self.alice)
        self.assertEqual(self.client.delete(self.url(f'requests/{erin.pk}/')).status_code, 204)
        self.assertNotIn(erin.pk, self.member_ids())

    def test_invite_link_lets_a_new_member_join_and_see_only_later_messages(self):
        self.send_text(self.group_id, 'before the join')
        code = self.client.get(self.url('invite/')).json()['code']
        erin = self.make_user('erin')
        self.sign_in(erin)
        preview = self.client.get(f'/api/chat/invites/{code}/').json()
        self.assertEqual(preview['title'], 'Team')
        self.assertFalse(preview['already_member'])

        joined = self.client.post(f'/api/chat/invites/{code}/join/').json()
        self.assertEqual(joined['status'], 'joined')
        self.assertIn(erin.pk, {m['id'] for m in joined['conversation']['members']})

        self.sign_in(self.alice)
        self.send_text(self.group_id, 'after the join')
        self.sign_in(erin)
        bodies = [m['body'] for m in self.client.get(messages_url(self.group_id)).json()['results']]
        self.assertIn('after the join', bodies)
        self.assertNotIn('before the join', bodies)
        self.assertIn('erin joined using the invite link', bodies)

    def test_new_members_cannot_fetch_media_sent_before_they_joined(self):
        sent = self.client.post(
            messages_url(self.group_id),
            {'kind': 'voice_note', 'file': SimpleUploadedFile('a.m4a', M4A_BYTES), 'duration_ms': 4000},
            format='multipart',
        ).json()
        code = self.client.get(self.url('invite/')).json()['code']
        erin = self.make_user('erin')
        self.sign_in(erin)
        self.client.post(f'/api/chat/invites/{code}/join/')
        self.assertEqual(self.client.get(f'/api/chat/messages/{sent["id"]}/media/').status_code, 404)

    def test_resetting_the_invite_link_revokes_the_old_code(self):
        old = self.client.get(self.url('invite/')).json()['code']
        new = self.client.post(self.url('invite/reset/')).json()['code']
        self.assertNotEqual(old, new)
        self.assertEqual(self.client.get(f'/api/chat/invites/{old}/').status_code, 404)
        self.assertEqual(self.client.get(f'/api/chat/invites/{new}/').status_code, 200)

    def test_invite_link_with_approval_creates_a_request(self):
        self.sign_in(self.alice)
        self.client.patch(self.url(), {'approve_new_members': True}, format='json')
        code = self.client.get(self.url('invite/')).json()['code']
        erin = self.make_user('erin')
        self.sign_in(erin)
        self.assertEqual(self.client.post(f'/api/chat/invites/{code}/join/').json()['status'], 'requested')
        self.sign_in(self.alice)
        self.assertEqual(
            [r['user']['id'] for r in self.client.get(self.url('requests/')).json()['results']],
            [erin.pk],
        )

    def test_invite_link_can_be_restricted_to_admins(self):
        self.sign_in(self.alice)
        self.client.patch(self.url(), {'invite_admins_only': True}, format='json')
        self.sign_in(self.bob)
        self.assertEqual(self.client.get(self.url('invite/')).status_code, 403)
        self.assertEqual(self.client.post(self.url('invite/reset/')).status_code, 403)

    def test_mute_hides_the_group_from_push_notifications(self):
        self.sign_in(self.alice)
        self.assertEqual(
            self.client.put(self.url('mute/'), {'duration': '8h'}, format='json').status_code,
            200,
        )
        self.sign_in(self.bob)
        self.client.put(self.url('mute/'), {'duration': 'always'}, format='json')
        self.assertIsNotNone(self.client.get(self.url()).json()['muted_until'])

        self.sign_in(self.alice)
        with mock.patch('chat.views.notify_users') as notify:
            self.send_text(self.group_id, 'hello')
        notified = set(notify.call_args.args[0])
        self.assertEqual(notified, {self.dave.pk})

        self.sign_in(self.bob)
        self.client.put(self.url('mute/'), {'duration': 'off'}, format='json')
        self.assertIsNone(self.client.get(self.url()).json()['muted_until'])

    def test_mute_rejects_unknown_durations(self):
        self.assertEqual(self.client.put(self.url('mute/'), {'duration': '2h'}, format='json').status_code, 400)

    def test_group_icon_can_be_set_and_removed(self):
        self.sign_in(self.alice)
        buffer = io.BytesIO()
        Image.new('RGB', (64, 64), (200, 40, 40)).save(buffer, format='PNG')
        upload = SimpleUploadedFile('icon.png', buffer.getvalue(), content_type='image/png')
        res = self.client.post(self.url('icon/'), {'image': upload}, format='multipart')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertIsNotNone(res.json()['icon_url'])
        self.assertIn('changed the group icon', self.system_bodies()[-1])

        res = self.client.delete(self.url('icon/'))
        self.assertIsNone(res.json()['icon_url'])

    def test_system_messages_cannot_be_posted_or_deleted(self):
        forged = self.client.post(messages_url(self.group_id), {'kind': 'system', 'body': 'x'}, format='json')
        self.assertEqual(forged.status_code, 400)
        self.client.delete(self.member_url(self.dave))
        notice = Message.objects.filter(conversation_id=self.group_id, kind=Message.Kind.SYSTEM).last()
        res = self.client.delete(f'/api/chat/messages/{notice.pk}/')
        self.assertEqual(res.status_code, 403)


class ReactionTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        self.conversation_id = self.direct_with(self.bob)
        self.message = self.send_text(self.conversation_id, 'Lunch at noon?')

    def reactions_url(self, message_id=None):
        return f'/api/chat/messages/{message_id or self.message["id"]}/reaction/'

    def test_members_see_each_others_reactions(self):
        self.sign_in(self.bob)
        res = self.client.put(self.reactions_url(), {'emoji': '👍'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['reactions'], [{'user_id': self.bob.pk, 'emoji': '👍'}])

        self.sign_in(self.alice)
        listed = self.client.get(messages_url(self.conversation_id)).json()['results'][0]
        self.assertEqual(listed['reactions'], [{'user_id': self.bob.pk, 'emoji': '👍'}])

    def test_reacting_again_replaces_the_previous_emoji(self):
        self.sign_in(self.bob)
        self.client.put(self.reactions_url(), {'emoji': '❤️'}, format='json')
        res = self.client.put(self.reactions_url(), {'emoji': '😂'}, format='json')
        self.assertEqual(res.json()['reactions'], [{'user_id': self.bob.pk, 'emoji': '😂'}])

    def test_removing_a_reaction_leaves_other_people_untouched(self):
        self.sign_in(self.alice)
        self.client.put(self.reactions_url(), {'emoji': '🙏'}, format='json')
        self.sign_in(self.bob)
        self.client.put(self.reactions_url(), {'emoji': '👍'}, format='json')

        res = self.client.delete(self.reactions_url())
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['reactions'], [{'user_id': self.alice.pk, 'emoji': '🙏'}])

    def test_only_the_offered_emoji_are_accepted(self):
        self.sign_in(self.bob)
        res = self.client.put(self.reactions_url(), {'emoji': 'x'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('emoji', res.json())

    def test_non_members_cannot_react(self):
        self.sign_in(self.carol)
        res = self.client.put(self.reactions_url(), {'emoji': '👍'}, format='json')
        self.assertEqual(res.status_code, 404)

    def test_system_notices_cannot_be_reacted_to(self):
        group = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()
        notice = Message.objects.filter(conversation_id=group['id'], kind=Message.Kind.SYSTEM).first()
        res = self.client.put(self.reactions_url(notice.pk), {'emoji': '👍'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_people_added_later_cannot_react_to_earlier_messages(self):
        erin = self.make_user('erin')
        group = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()
        earlier = self.send_text(group['id'], 'before erin')
        self.client.post(f'{CONVERSATIONS}{group["id"]}/members/', {'user_ids': [erin.pk]}, format='json')

        self.sign_in(erin)
        res = self.client.put(self.reactions_url(earlier['id']), {'emoji': '👍'}, format='json')
        self.assertEqual(res.status_code, 404)

    def test_reaction_changes_are_published_to_the_room(self):
        self.sign_in(self.bob)
        with mock.patch('chat.views.publish_room') as publish:
            self.client.put(self.reactions_url(), {'emoji': '😮'}, format='json')
        publish.assert_called_once_with(
            self.conversation_id,
            'message.reactions',
            {
                'id': self.message['id'],
                'conversation_id': self.conversation_id,
                'reactions': [{'user_id': self.bob.pk, 'emoji': '😮'}],
            },
        )


class ReplyTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        self.conversation_id = self.direct_with(self.bob)
        self.original = self.send_text(self.conversation_id, 'Lunch at noon?')

    def reply(self, body, reply_to_id, conversation_id=None):
        return self.client.post(
            messages_url(conversation_id or self.conversation_id),
            {'kind': 'text', 'body': body, 'reply_to_id': reply_to_id},
            format='json',
        )

    def test_reply_carries_a_preview_of_the_original(self):
        self.sign_in(self.bob)
        res = self.reply('Yes, see you there', self.original['id'])
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['reply_to_id'], self.original['id'])
        self.assertEqual(
            res.json()['reply_to'],
            {'id': self.original['id'], 'sender_id': self.alice.pk, 'kind': 'text', 'body': 'Lunch at noon?'},
        )

        self.sign_in(self.alice)
        listed = self.client.get(messages_url(self.conversation_id)).json()['results'][0]
        self.assertEqual(listed['reply_to']['body'], 'Lunch at noon?')

    def test_plain_messages_have_no_preview(self):
        listed = self.client.get(messages_url(self.conversation_id)).json()['results'][-1]
        self.assertIsNone(listed['reply_to_id'])
        self.assertIsNone(listed['reply_to'])

    def test_reply_must_be_a_message_in_this_conversation(self):
        other = self.direct_with(self.dave)
        outside = self.send_text(other, 'Not for bob')
        res = self.reply('Quoting you', outside['id'])
        self.assertEqual(res.status_code, 400)
        self.assertIn('reply_to_id', res.json())

    def test_system_notices_cannot_be_replied_to(self):
        group = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()
        notice = Message.objects.filter(conversation_id=group['id'], kind=Message.Kind.SYSTEM).first()
        res = self.reply('Noted', notice.pk, conversation_id=group['id'])
        self.assertEqual(res.status_code, 400)

    def test_reply_id_must_be_a_whole_number(self):
        res = self.reply('Hmm', 'abc')
        self.assertEqual(res.status_code, 400)
        self.assertIn('reply_to_id', res.json())

    def test_people_added_later_get_no_preview_of_earlier_messages(self):
        erin = self.make_user('erin')
        group = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()
        earlier = self.send_text(group['id'], 'Secret plan')
        self.sign_in(self.alice)
        self.client.post(f'{CONVERSATIONS}{group["id"]}/members/', {'user_ids': [erin.pk]}, format='json')
        self.sign_in(self.bob)
        self.reply('Count me in', earlier['id'], conversation_id=group['id'])

        self.sign_in(erin)
        listed = self.client.get(messages_url(group['id'])).json()['results']
        reply = next(m for m in listed if m['body'] == 'Count me in')
        self.assertIsNone(reply['reply_to_id'])
        self.assertIsNone(reply['reply_to'])
        self.assertFalse(any(m['body'] == 'Secret plan' for m in listed))
        self.assertEqual(self.reply('Me too', earlier['id'], conversation_id=group['id']).status_code, 400)

    def test_deleting_the_original_leaves_the_reply_without_a_preview(self):
        self.sign_in(self.bob)
        reply = self.reply('Yes', self.original['id']).json()
        self.sign_in(self.alice)
        self.assertEqual(self.client.delete(f'/api/chat/messages/{self.original["id"]}/').status_code, 204)

        listed = self.client.get(messages_url(self.conversation_id)).json()['results']
        remaining = next(m for m in listed if m['id'] == reply['id'])
        self.assertIsNone(remaining['reply_to_id'])
        self.assertIsNone(remaining['reply_to'])

    def test_search_results_keep_the_preview(self):
        self.sign_in(self.bob)
        self.reply('Yes, noon works', self.original['id'])
        self.sign_in(self.alice)
        found = self.client.get(f'{messages_url(self.conversation_id)}search/?q=noon').json()['results']
        self.assertEqual(found[0]['reply_to']['body'], 'Lunch at noon?')


class PinTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        self.group_id = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()['id']
        self.note = self.send_text(self.group_id, 'Meeting at 5')

    def pin_url(self, message_id):
        return f'/api/chat/messages/{message_id}/pin/'

    def pinned_url(self, conversation_id=None):
        return f'{CONVERSATIONS}{conversation_id or self.group_id}/pinned/'

    def pinned_ids(self, conversation_id=None):
        return [m['id'] for m in self.client.get(self.pinned_url(conversation_id)).json()['results']]

    def test_admin_pins_and_every_member_sees_the_pin(self):
        res = self.client.put(self.pin_url(self.note['id']))
        self.assertEqual(res.status_code, 200)
        self.assertEqual([m['id'] for m in res.json()['results']], [self.note['id']])

        self.sign_in(self.bob)
        self.assertEqual(self.pinned_ids(), [self.note['id']])

    def test_members_cannot_pin_in_groups(self):
        self.sign_in(self.bob)
        res = self.client.put(self.pin_url(self.note['id']))
        self.assertEqual(res.status_code, 403)
        self.assertEqual(self.pinned_ids(), [])

    def test_members_cannot_unpin_in_groups(self):
        self.client.put(self.pin_url(self.note['id']))
        self.sign_in(self.bob)
        self.assertEqual(self.client.delete(self.pin_url(self.note['id'])).status_code, 403)
        self.assertEqual(self.pinned_ids(), [self.note['id']])

    def test_either_person_can_pin_in_a_direct_chat(self):
        direct_id = self.direct_with(self.bob)
        note = self.send_text(direct_id, 'Pick a day')
        self.sign_in(self.bob)
        res = self.client.put(self.pin_url(note['id']))
        self.assertEqual(res.status_code, 200)
        self.sign_in(self.alice)
        self.assertEqual(self.pinned_ids(direct_id), [note['id']])

    def test_no_more_than_three_pins_until_one_is_removed(self):
        notes = [self.send_text(self.group_id, f'Note {n}') for n in range(4)]
        for note in notes[:3]:
            self.assertEqual(self.client.put(self.pin_url(note['id'])).status_code, 200)

        res = self.client.put(self.pin_url(notes[3]['id']))
        self.assertEqual(res.status_code, 400)
        self.assertIn('detail', res.json())

        self.client.delete(self.pin_url(notes[0]['id']))
        self.assertEqual(self.client.put(self.pin_url(notes[3]['id'])).status_code, 200)

    def test_pinning_twice_is_harmless(self):
        self.client.put(self.pin_url(self.note['id']))
        res = self.client.put(self.pin_url(self.note['id']))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.json()['results']), 1)

    def test_system_notices_cannot_be_pinned(self):
        notice = Message.objects.filter(conversation_id=self.group_id, kind=Message.Kind.SYSTEM).first()
        res = self.client.put(self.pin_url(notice.pk))
        self.assertEqual(res.status_code, 400)

    def test_newest_pin_comes_first(self):
        other = self.send_text(self.group_id, 'Bring slides')
        self.client.put(self.pin_url(self.note['id']))
        self.client.put(self.pin_url(other['id']))
        self.assertEqual(self.pinned_ids(), [other['id'], self.note['id']])

    def test_people_added_later_neither_see_nor_pin_earlier_pins(self):
        erin = self.make_user('erin')
        self.client.put(self.pin_url(self.note['id']))
        self.client.post(f'{CONVERSATIONS}{self.group_id}/members/', {'user_ids': [erin.pk]}, format='json')

        self.sign_in(erin)
        self.assertEqual(self.pinned_ids(), [])
        self.assertEqual(self.client.put(self.pin_url(self.note['id'])).status_code, 404)

    def test_deleting_a_pinned_message_removes_it_from_the_pins(self):
        self.client.put(self.pin_url(self.note['id']))
        self.assertEqual(self.client.delete(f'/api/chat/messages/{self.note["id"]}/').status_code, 204)
        self.assertEqual(self.pinned_ids(), [])

    def test_pin_changes_are_published_to_the_room(self):
        with mock.patch('chat.views.publish_room') as publish:
            self.client.put(self.pin_url(self.note['id']))
        publish.assert_called_once_with(self.group_id, 'message.pins', {'conversation_id': self.group_id})

    def test_non_members_cannot_see_pins(self):
        self.client.put(self.pin_url(self.note['id']))
        self.sign_in(self.carol)
        self.assertEqual(self.client.get(self.pinned_url()).status_code, 404)


class PollTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        self.conversation_id = self.direct_with(self.bob)

    def polls_url(self, conversation_id=None):
        return f'{CONVERSATIONS}{conversation_id or self.conversation_id}/polls/'

    def vote_url(self, message_id):
        return f'/api/chat/messages/{message_id}/poll/vote/'

    def create_poll(self, question='Lunch?', options=('Pizza', 'Sushi'), conversation_id=None, **extra):
        res = self.client.post(
            self.polls_url(conversation_id),
            {'question': question, 'options': list(options), **extra},
            format='json',
        )
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def option_ids(self, poll_message):
        return [option['id'] for option in poll_message['poll']['options']]

    def votes_for(self, message_id):
        listed = self.client.get(messages_url(self.conversation_id)).json()['results']
        return next(m for m in listed if m['id'] == message_id)['poll']['votes']

    def test_members_create_a_poll_with_options_in_order(self):
        poll = self.create_poll(options=('Pizza', 'Sushi', 'Salad'))
        self.assertEqual(poll['kind'], 'poll')
        self.assertEqual(poll['body'], 'Lunch?')
        self.assertEqual(poll['poll']['question'], 'Lunch?')
        self.assertFalse(poll['poll']['allow_multiple'])
        self.assertEqual([o['text'] for o in poll['poll']['options']], ['Pizza', 'Sushi', 'Salad'])
        self.assertEqual(poll['poll']['votes'], [])

    def test_poll_can_reply_to_a_visible_message_and_carries_its_preview(self):
        note = self.send_text(self.conversation_id, 'Where to eat?')
        res = self.client.post(
            self.polls_url(),
            {'question': 'Lunch?', 'options': ['Pizza', 'Sushi'], 'reply_to_id': note['id']},
            format='json',
        )
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()['reply_to_id'], note['id'])
        self.assertEqual(res.json()['reply_to']['body'], 'Where to eat?')

    def test_poll_reply_must_be_a_visible_message(self):
        res = self.client.post(
            self.polls_url(),
            {'question': 'Lunch?', 'options': ['Pizza', 'Sushi'], 'reply_to_id': 999999},
            format='json',
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('reply_to_id', res.json())

    def test_poll_cannot_be_posted_as_a_raw_message_kind(self):
        res = self.client.post(messages_url(self.conversation_id), {'kind': 'poll', 'body': 'Fake'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_poll_needs_a_question_and_two_different_options(self):
        cases = [
            {'question': '', 'options': ['A', 'B']},
            {'question': 'Q?', 'options': ['Only one']},
            {'question': 'Q?', 'options': ['Same', 'same ']},
            {'question': 'Q?', 'options': [str(n) for n in range(13)]},
            {'question': 'Q?', 'options': ['A' * 101, 'B']},
        ]
        for payload in cases:
            res = self.client.post(self.polls_url(), payload, format='json')
            self.assertEqual(res.status_code, 400, payload)
        self.assertFalse(Message.objects.filter(kind=Message.Kind.POLL).exists())

    def test_single_choice_poll_rejects_more_than_one_option(self):
        poll = self.create_poll()
        first, second = self.option_ids(poll)
        res = self.client.put(self.vote_url(poll['id']), {'option_ids': [first, second]}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('option_ids', res.json())

    def test_multiple_choice_poll_accepts_several_options(self):
        poll = self.create_poll(allow_multiple=True, options=('Pizza', 'Sushi', 'Salad'))
        first, _, third = self.option_ids(poll)
        res = self.client.put(self.vote_url(poll['id']), {'option_ids': [first, third]}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            sorted(v['option_id'] for v in res.json()['poll']['votes'] if v['user_id'] == self.alice.pk),
            sorted([first, third]),
        )

    def test_voting_again_replaces_the_previous_choice(self):
        poll = self.create_poll()
        first, second = self.option_ids(poll)
        self.client.put(self.vote_url(poll['id']), {'option_ids': [first]}, format='json')
        self.client.put(self.vote_url(poll['id']), {'option_ids': [second]}, format='json')
        self.assertEqual(self.votes_for(poll['id']), [{'user_id': self.alice.pk, 'option_id': second}])

    def test_an_empty_vote_retracts_the_choice_and_leaves_others(self):
        poll = self.create_poll()
        first, second = self.option_ids(poll)
        self.client.put(self.vote_url(poll['id']), {'option_ids': [first]}, format='json')
        self.sign_in(self.bob)
        self.client.put(self.vote_url(poll['id']), {'option_ids': [second]}, format='json')

        self.sign_in(self.alice)
        res = self.client.put(self.vote_url(poll['id']), {'option_ids': []}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.votes_for(poll['id']), [{'user_id': self.bob.pk, 'option_id': second}])

    def test_votes_must_be_options_of_this_poll(self):
        first_poll = self.create_poll(question='First?')
        second_poll = self.create_poll(question='Second?', options=('Yes', 'No'))
        foreign_option = self.option_ids(second_poll)[0]
        res = self.client.put(self.vote_url(first_poll['id']), {'option_ids': [foreign_option]}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_votes_on_ordinary_messages_are_not_found(self):
        note = self.send_text(self.conversation_id, 'Not a poll')
        res = self.client.put(self.vote_url(note['id']), {'option_ids': [1]}, format='json')
        self.assertEqual(res.status_code, 404)

    def test_non_members_cannot_create_or_vote(self):
        poll = self.create_poll()
        self.sign_in(self.carol)
        self.assertEqual(self.client.post(self.polls_url(), {'question': 'Q', 'options': ['A', 'B']}, format='json').status_code, 404)
        option = self.option_ids(poll)[0]
        self.assertEqual(self.client.put(self.vote_url(poll['id']), {'option_ids': [option]}, format='json').status_code, 404)

    def test_people_added_later_cannot_vote_on_earlier_polls(self):
        erin = self.make_user('erin')
        group = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()
        earlier = self.create_poll(conversation_id=group['id'])
        self.client.post(f'{CONVERSATIONS}{group["id"]}/members/', {'user_ids': [erin.pk]}, format='json')

        self.sign_in(erin)
        option = self.option_ids(earlier)[0]
        res = self.client.put(self.vote_url(earlier['id']), {'option_ids': [option]}, format='json')
        self.assertEqual(res.status_code, 404)

    def test_votes_are_published_to_the_room(self):
        poll = self.create_poll()
        option = self.option_ids(poll)[1]
        with mock.patch('chat.views.publish_room') as publish:
            self.client.put(self.vote_url(poll['id']), {'option_ids': [option]}, format='json')
        publish.assert_called_once_with(
            self.conversation_id,
            'poll.updated',
            {
                'id': poll['id'],
                'conversation_id': self.conversation_id,
                'poll': {
                    'id': poll['id'],
                    'question': 'Lunch?',
                    'allow_multiple': False,
                    'anonymous': False,
                    'closed': False,
                    'options': poll['poll']['options'],
                    'votes': [{'user_id': self.alice.pk, 'option_id': option}],
                    'voter_count': 1,
                },
            },
        )

    def test_group_members_cannot_post_polls_when_admins_only(self):
        group_id = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()['id']
        self.client.patch(f'{CONVERSATIONS}{group_id}/', {'send_admins_only': True}, format='json')
        self.sign_in(self.bob)
        res = self.client.post(self.polls_url(group_id), {'question': 'Q', 'options': ['A', 'B']}, format='json')
        self.assertEqual(res.status_code, 403)

    def test_admins_can_pin_a_poll_and_members_see_its_votes(self):
        group_id = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()['id']
        poll = self.create_poll(conversation_id=group_id)
        option = self.option_ids(poll)[0]
        self.client.put(f'/api/chat/messages/{poll["id"]}/pin/')

        self.sign_in(self.bob)
        self.client.put(self.vote_url(poll['id']), {'option_ids': [option]}, format='json')
        pinned = self.client.get(f'{CONVERSATIONS}{group_id}/pinned/').json()['results']
        self.assertEqual(pinned[0]['id'], poll['id'])
        self.assertEqual(pinned[0]['poll']['votes'], [{'user_id': self.bob.pk, 'option_id': option}])

    def close_url(self, message_id):
        return f'/api/chat/messages/{message_id}/poll/close/'

    def test_author_closes_a_poll_and_votes_are_refused_afterwards(self):
        poll = self.create_poll()
        res = self.client.post(self.close_url(poll['id']))
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.json()['poll']['closed'])
        option = self.option_ids(poll)[0]
        res = self.client.put(self.vote_url(poll['id']), {'option_ids': [option]}, format='json')
        self.assertEqual(res.status_code, 409)
        self.assertEqual(self.votes_for(poll['id']), [])

    def test_closing_twice_is_harmless(self):
        poll = self.create_poll()
        self.client.post(self.close_url(poll['id']))
        res = self.client.post(self.close_url(poll['id']))
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()['poll']['closed'])

    def test_other_people_cannot_close_a_direct_poll(self):
        poll = self.create_poll()
        self.sign_in(self.bob)
        res = self.client.post(self.close_url(poll['id']))
        self.assertEqual(res.status_code, 403)
        self.assertEqual(self.votes_for(poll['id']), [])

    def test_group_admins_can_close_anyones_poll_and_plain_members_cannot(self):
        res = self.client.post(CONVERSATIONS, {'kind': 'group', 'title': 'Crew', 'user_ids': [self.bob.pk, self.dave.pk]}, format='json')
        group_id = res.json()['id']
        poll = self.create_poll(conversation_id=group_id)
        self.sign_in(self.bob)
        self.assertEqual(self.client.post(self.close_url(poll['id'])).status_code, 403)
        self.sign_in(self.alice)
        res = self.client.post(self.close_url(poll['id']))
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.json()['poll']['closed'])


class DisappearingTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        self.group_id = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()['id']
        self.direct_id = self.direct_with(self.bob)

    def timer_url(self, conversation_id):
        return f'{CONVERSATIONS}{conversation_id}/disappearing/'

    def set_timer(self, conversation_id, seconds):
        return self.client.put(self.timer_url(conversation_id), {'seconds': seconds}, format='json')

    def expire(self, message_id):
        Message.objects.filter(pk=message_id).update(expires_at=timezone.now() - timedelta(seconds=1))

    def test_admin_turns_on_a_timer_and_the_group_is_told(self):
        res = self.set_timer(self.group_id, 604800)
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['disappearing_seconds'], 604800)
        notices = [m['body'] for m in self.client.get(messages_url(self.group_id)).json()['results'] if m['kind'] == 'system']
        self.assertTrue(any('turned on disappearing messages. New messages disappear after 7 days.' in n for n in notices))

    def test_every_member_sees_the_current_timer(self):
        self.set_timer(self.group_id, 86400)
        self.sign_in(self.bob)
        detail = self.client.get(f'{CONVERSATIONS}{self.group_id}/').json()
        self.assertEqual(detail['disappearing_seconds'], 86400)

    def test_members_cannot_change_the_timer_in_a_group(self):
        self.sign_in(self.bob)
        res = self.set_timer(self.group_id, 86400)
        self.assertEqual(res.status_code, 403)
        self.sign_in(self.alice)
        self.assertIsNone(self.client.get(f'{CONVERSATIONS}{self.group_id}/').json()['disappearing_seconds'])

    def test_either_person_can_change_the_timer_in_a_direct_chat(self):
        self.assertEqual(self.set_timer(self.direct_id, 86400).status_code, 200)
        self.sign_in(self.bob)
        res = self.set_timer(self.direct_id, None)
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(res.json()['disappearing_seconds'])

    def test_only_the_offered_timers_are_accepted(self):
        for payload in ({'seconds': 3600}, {'seconds': '7 days'}, {'seconds': 0}, {}):
            res = self.client.put(self.timer_url(self.group_id), payload, format='json')
            self.assertEqual(res.status_code, 400, payload)

    def test_people_outside_the_conversation_cannot_see_or_change_the_timer(self):
        self.sign_in(self.carol)
        self.assertEqual(self.set_timer(self.group_id, 86400).status_code, 404)

    def test_new_messages_expire_after_the_timer_and_older_ones_do_not(self):
        older = self.send_text(self.group_id, 'Before the timer')
        self.set_timer(self.group_id, 86400)
        newer = self.send_text(self.group_id, 'After the timer')
        self.assertIsNone(Message.objects.get(pk=older['id']).expires_at)
        message = Message.objects.get(pk=newer['id'])
        self.assertLess(abs((message.expires_at - message.created_at) - timedelta(days=1)), timedelta(minutes=1))

    def test_turning_the_timer_off_stops_new_messages_expiring(self):
        self.set_timer(self.group_id, 86400)
        self.set_timer(self.group_id, None)
        sent = self.send_text(self.group_id, 'Stays put')
        self.assertIsNone(Message.objects.get(pk=sent['id']).expires_at)

    def test_setting_the_same_timer_again_adds_no_notice(self):
        self.set_timer(self.group_id, 86400)
        self.set_timer(self.group_id, 86400)
        notices = [m for m in self.client.get(messages_url(self.group_id)).json()['results'] if 'turned on disappearing' in m['body']]
        self.assertEqual(len(notices), 1)

    def test_changing_the_timer_refreshes_every_inbox(self):
        with mock.patch('chat.groups.publish_user') as publish:
            self.set_timer(self.direct_id, 86400)
        recipients = {call.args[0] for call in publish.call_args_list if call.args[1] == 'conversation.updated'}
        self.assertEqual(recipients, {self.alice.pk, self.bob.pk})

    def test_expired_messages_disappear_from_every_read(self):
        keep = self.send_text(self.group_id, 'keep this')
        gone = self.send_text(self.group_id, 'gone soon')
        self.client.put(f'/api/chat/messages/{gone["id"]}/pin/')
        self.expire(gone['id'])
        self.sign_in(self.bob)

        listed = [m['id'] for m in self.client.get(messages_url(self.group_id)).json()['results']]
        self.assertNotIn(gone['id'], listed)
        self.assertIn(keep['id'], listed)
        self.assertEqual(self.client.get(f'{messages_url(self.group_id)}search/?q=gone').json()['results'], [])
        self.assertEqual(self.client.get(f'{CONVERSATIONS}{self.group_id}/pinned/').json()['results'], [])
        self.assertEqual(self.client.put(f'/api/chat/messages/{gone["id"]}/reaction/', {'emoji': '👍'}, format='json').status_code, 404)
        self.assertEqual(
            self.client.post(messages_url(self.group_id), {'kind': 'text', 'body': 'Quoting', 'reply_to_id': gone['id']}, format='json').status_code,
            400,
        )
        conversations = {c['id']: c for c in self.client.get(CONVERSATIONS).json()['results']}
        self.assertEqual(conversations[self.group_id]['last_message']['id'], keep['id'])

    def test_replies_lose_their_quote_when_the_original_expires(self):
        original = self.send_text(self.group_id, 'Original')
        self.client.post(
            messages_url(self.group_id),
            {'kind': 'text', 'body': 'Replying', 'reply_to_id': original['id']},
            format='json',
        )
        self.expire(original['id'])
        reply = next(m for m in self.client.get(messages_url(self.group_id)).json()['results'] if m['body'] == 'Replying')
        self.assertIsNone(reply['reply_to'])
        self.assertIsNone(reply['reply_to_id'])


class ExpirySweepTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        self.group_id = self.client.post(
            CONVERSATIONS,
            {'kind': 'group', 'title': 'Team', 'user_ids': [self.bob.pk, self.dave.pk]},
            format='json',
        ).json()['id']
        self.client.put(f'{CONVERSATIONS}{self.group_id}/disappearing/', {'seconds': 86400}, format='json')

    def expire(self, message_id):
        Message.objects.filter(pk=message_id).update(expires_at=timezone.now() - timedelta(seconds=1))

    def test_sweep_deletes_expired_messages_and_their_media(self):
        res = self.send_media(self.group_id, 'voice_note', M4A_BYTES, 'note.m4a')
        self.assertEqual(res.status_code, 201, res.content)
        message = Message.objects.get(pk=res.json()['id'])
        storage = Message._meta.get_field('media').storage
        self.assertTrue(storage.exists(message.media.name))
        self.expire(message.pk)

        self.assertEqual(expire_due_messages(), 1)
        self.assertFalse(Message.objects.filter(pk=message.pk).exists())
        self.assertFalse(storage.exists(message.media.name))

    def test_sweep_leaves_unexpired_and_non_disappearing_messages_alone(self):
        expiring = self.send_text(self.group_id, 'Expires')
        staying = self.send_text(self.group_id, 'Stays')
        plain = self.send_text(self.direct_with(self.bob), 'Plain direct message')
        self.expire(expiring['id'])

        self.assertEqual(expire_due_messages(), 1)
        self.assertTrue(Message.objects.filter(pk=staying['id']).exists())
        self.assertTrue(Message.objects.filter(pk=plain['id']).exists())

    def test_expired_pinned_message_is_unpinned_and_the_room_is_told(self):
        note = self.send_text(self.group_id, 'Pinned note')
        self.client.put(f'/api/chat/messages/{note["id"]}/pin/')
        self.expire(note['id'])

        with mock.patch('chat.expiry.publish_room') as publish:
            expire_due_messages()
        publish.assert_any_call(self.group_id, 'message.deleted', {'id': note['id'], 'conversation_id': self.group_id})
        publish.assert_any_call(self.group_id, 'message.pins', {'conversation_id': self.group_id})

    def test_inboxes_are_refreshed_when_a_preview_disappears(self):
        note = self.send_text(self.group_id, 'Preview')
        self.expire(note['id'])
        with mock.patch('chat.groups.publish_user') as publish:
            expire_due_messages()
        recipients = {call.args[0] for call in publish.call_args_list if call.args[1] == 'conversation.updated'}
        self.assertEqual(recipients, {self.alice.pk, self.bob.pk, self.dave.pk})

    def test_worker_command_runs_one_sweep_when_redis_is_configured(self):
        note = self.send_text(self.group_id, 'Command sweep')
        self.expire(note['id'])
        with override_settings(REDIS_URL='redis://example:6379/0'):
            call_command('expire_messages', '--once')
        self.assertFalse(Message.objects.filter(pk=note['id']).exists())

    def test_worker_command_refuses_to_run_without_redis(self):
        with override_settings(REDIS_URL=''):
            with self.assertRaises(CommandError):
                call_command('expire_messages', '--once')


class AnonymousPollTests(ChatTestBase):
    def setUp(self):
        super().setUp()
        self.conversation_id = self.direct_with(self.bob)

    def create_poll(self, **extra):
        res = self.client.post(
            f'{CONVERSATIONS}{self.conversation_id}/polls/',
            {'question': 'Secret?', 'options': ['Yes', 'No'], **extra},
            format='json',
        )
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def vote(self, user, message_id, option_id):
        self.sign_in(user)
        res = self.client.put(f'/api/chat/messages/{message_id}/poll/vote/', {'option_ids': [option_id]}, format='json')
        self.assertEqual(res.status_code, 200, res.content)

    def listed_poll(self, message_id):
        listed = self.client.get(messages_url(self.conversation_id)).json()['results']
        return next(m for m in listed if m['id'] == message_id)['poll']

    def test_polls_are_named_unless_marked_anonymous(self):
        self.assertFalse(self.create_poll()['poll']['anonymous'])
        self.assertTrue(self.create_poll(anonymous=True)['poll']['anonymous'])

    def test_anonymous_polls_hide_who_chose_what_but_count_voters(self):
        poll = self.create_poll(anonymous=True)
        option = poll['poll']['options'][0]['id']
        self.vote(self.bob, poll['id'], option)
        self.sign_in(self.alice)
        seen = self.listed_poll(poll['id'])
        self.assertEqual(seen['votes'], [{'user_id': None, 'option_id': option}])
        self.assertEqual(seen['voter_count'], 1)

    def test_voters_still_see_their_own_choice_in_an_anonymous_poll(self):
        poll = self.create_poll(anonymous=True)
        option = poll['poll']['options'][1]['id']
        self.vote(self.bob, poll['id'], option)
        self.sign_in(self.bob)
        self.assertEqual(self.listed_poll(poll['id'])['votes'], [{'user_id': self.bob.pk, 'option_id': option}])

    def test_named_polls_keep_voter_identities(self):
        poll = self.create_poll()
        option = poll['poll']['options'][0]['id']
        self.vote(self.bob, poll['id'], option)
        self.sign_in(self.alice)
        self.assertEqual(self.listed_poll(poll['id'])['votes'], [{'user_id': self.bob.pk, 'option_id': option}])

