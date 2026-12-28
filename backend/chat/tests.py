from django.core.files.uploadedfile import SimpleUploadedFile

from accounts.models import User
from common.testing import M4A_BYTES, MP4_BYTES, BridgeTestCase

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

    def detail_url(self):
        return f'{CONVERSATIONS}{self.group_id}/'

    def members_url(self):
        return f'{CONVERSATIONS}{self.group_id}/members/'

    def member_url(self, user):
        return f'{CONVERSATIONS}{self.group_id}/members/{user.pk}/'

    def member_ids(self):
        return {m['id'] for m in self.client.get(self.detail_url()).json()['members']}

    def test_members_show_who_is_the_admin(self):
        res = self.client.get(self.detail_url())
        self.assertEqual(res.status_code, 200)
        admins = {m['id']: m['is_admin'] for m in res.json()['members']}
        self.assertEqual(admins, {self.alice.pk: True, self.bob.pk: False, self.dave.pk: False})

    def test_non_member_cannot_read_the_group(self):
        self.sign_in(self.carol)
        self.assertEqual(self.client.get(self.detail_url()).status_code, 404)

    def test_any_member_can_add_a_discoverable_person(self):
        erin = self.make_user('erin')
        self.sign_in(self.bob)
        res = self.client.post(self.members_url(), {'user_ids': [erin.pk]}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertIn(erin.pk, {m['id'] for m in res.json()['members']})
        self.assertTrue(Participant.objects.filter(conversation_id=self.group_id, user=erin).exists())

    def test_adding_rejects_hidden_people_and_ignores_existing_members(self):
        hidden = self.client.post(self.members_url(), {'user_ids': [self.carol.pk]}, format='json')
        self.assertEqual(hidden.status_code, 400)
        again = self.client.post(self.members_url(), {'user_ids': [self.dave.pk]}, format='json')
        self.assertEqual(again.status_code, 200)
        self.assertEqual(Participant.objects.filter(conversation_id=self.group_id).count(), 3)

    def test_direct_conversations_have_no_members_to_manage(self):
        direct = self.direct_with(self.bob)
        res = self.client.post(f'{CONVERSATIONS}{direct}/members/', {'user_ids': [self.dave.pk]}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_group_size_is_capped(self):
        extra = [self.make_user(f'extra{i}').pk for i in range(19)]
        res = self.client.post(self.members_url(), {'user_ids': extra}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Participant.objects.filter(conversation_id=self.group_id).count(), 3)

    def test_creator_removes_a_member_who_loses_access(self):
        res = self.client.delete(self.member_url(self.dave))
        self.assertEqual(res.status_code, 204)
        self.assertEqual(self.member_ids(), {self.alice.pk, self.bob.pk})

        self.sign_in(self.dave)
        self.assertEqual(self.client.get(self.detail_url()).status_code, 404)
        listed = self.client.get(CONVERSATIONS).json()['results']
        self.assertNotIn(self.group_id, [c['id'] for c in listed])

    def test_only_the_creator_can_remove_others(self):
        self.sign_in(self.bob)
        res = self.client.delete(self.member_url(self.dave))
        self.assertEqual(res.status_code, 403)
        self.assertTrue(Participant.objects.filter(conversation_id=self.group_id, user=self.dave).exists())

    def test_member_can_leave_and_the_group_continues(self):
        self.sign_in(self.bob)
        self.assertEqual(self.client.delete(self.member_url(self.bob)).status_code, 204)
        self.assertEqual(self.client.get(self.detail_url()).status_code, 404)

        self.sign_in(self.alice)
        self.assertEqual(self.member_ids(), {self.alice.pk, self.dave.pk})

    def test_when_the_creator_leaves_the_earliest_member_becomes_admin(self):
        self.assertEqual(self.client.delete(self.member_url(self.alice)).status_code, 204)
        self.assertEqual(Conversation.objects.get(pk=self.group_id).created_by, self.bob)

    def test_the_group_is_deleted_when_its_last_member_leaves(self):
        for user in (self.alice, self.bob, self.dave):
            self.sign_in(user)
            self.assertEqual(self.client.delete(self.member_url(user)).status_code, 204)
        self.assertFalse(Conversation.objects.filter(pk=self.group_id).exists())
