import json
import tempfile
from io import StringIO
from pathlib import Path

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from ai_bridge.models import SignFeedback
from calls.models import CallLog
from chat.models import Conversation, Message, Participant
from common.testing import BridgeTestCase

from .models import PushToken, User

PASSWORD = 'Correct-horse-42'


class ExportUserDataTests(TestCase):
    def setUp(self):
        self.ada = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.ben = User.objects.create_user(email='ben@example.com', password=PASSWORD)
        self.cy = User.objects.create_user(email='cy@example.com', password=PASSWORD)
        self.ada.profile.display_name = 'Ada'
        self.ada.profile.save()

        self.with_ben = Conversation.objects.create(kind=Conversation.Kind.DIRECT, direct_key='ada-ben')
        Participant.objects.create(conversation=self.with_ben, user=self.ada)
        Participant.objects.create(conversation=self.with_ben, user=self.ben)
        self.ada_says = Message.objects.create(
            conversation=self.with_ben, sender=self.ada, kind=Message.Kind.TEXT, body='hello ben',
        )
        Message.objects.create(
            conversation=self.with_ben, sender=self.ben, kind=Message.Kind.TEXT, body='a message from ben',
        )

        self.ben_cy = Conversation.objects.create(kind=Conversation.Kind.DIRECT, direct_key='ben-cy')
        Participant.objects.create(conversation=self.ben_cy, user=self.ben)
        Participant.objects.create(conversation=self.ben_cy, user=self.cy)
        Message.objects.create(conversation=self.ben_cy, sender=self.cy, kind=Message.Kind.TEXT, body='private')

        PushToken.objects.create(user=self.ada, token='ExponentPushToken[secret-value]', platform='android')
        CallLog.objects.create(caller=self.ada, callee=self.ben, media=CallLog.Media.VIDEO)
        CallLog.objects.create(caller=self.cy, callee=self.ada)
        CallLog.objects.create(caller=self.cy, callee=self.ben)
        SignFeedback.objects.create(
            user=self.ada, reference_text='lunch', predicted_text='lunch', kind='was_right',
            model_version='text-to-sign-dictionary-v1',
        )

    def export_for(self, user):
        directory = Path(tempfile.mkdtemp())
        output = directory / 'export.json'
        call_command('export_user_data', user.email, output=str(output), stdout=StringIO())
        return json.loads(output.read_text(encoding='utf-8'))

    def test_export_contains_only_the_users_own_data(self):
        data = self.export_for(self.ada)

        self.assertEqual(data['account']['email'], 'ada@example.com')
        self.assertEqual(data['profile']['display_name'], 'Ada')
        self.assertEqual([m['body'] for m in data['messages_sent']], ['hello ben'])
        self.assertEqual([c['id'] for c in data['conversations']], [self.with_ben.pk])
        self.assertEqual(len(data['calls']), 2)
        self.assertEqual({c['direction'] for c in data['calls']}, {'outgoing', 'incoming'})
        self.assertEqual(data['sign_feedback'][0]['reference_text'], 'lunch')

    def test_push_token_values_are_not_exported(self):
        data = self.export_for(self.ada)

        self.assertEqual(data['push_tokens'], [{'platform': 'android', 'created_at': data['push_tokens'][0]['created_at']}])
        self.assertNotIn('secret-value', json.dumps(data))

    def test_export_refuses_to_overwrite_an_existing_file(self):
        output = Path(tempfile.mkdtemp()) / 'export.json'
        output.write_text('keep me', encoding='utf-8')

        with self.assertRaises(CommandError):
            call_command('export_user_data', self.ada.email, output=str(output), stdout=StringIO())
        self.assertEqual(output.read_text(encoding='utf-8'), 'keep me')

    def test_unknown_email_is_rejected(self):
        with self.assertRaises(CommandError):
            call_command('export_user_data', 'nobody@example.com', output='/tmp/unused-export.json', stdout=StringIO())


class AccountExportApiTests(BridgeTestCase):
    url = '/api/auth/account/export/'

    def setUp(self):
        super().setUp()
        self.ada = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.ben = User.objects.create_user(email='ben@example.com', password=PASSWORD)
        conversation = Conversation.objects.create(kind=Conversation.Kind.DIRECT, direct_key='ada-ben')
        Participant.objects.create(conversation=conversation, user=self.ada)
        Participant.objects.create(conversation=conversation, user=self.ben)
        Message.objects.create(conversation=conversation, sender=self.ada, kind=Message.Kind.TEXT, body='hello ben')
        Message.objects.create(conversation=conversation, sender=self.ben, kind=Message.Kind.TEXT, body='ben only words')
        self.sign_in(self.ada)

    def test_wrong_password_is_refused(self):
        res = self.client.post(self.url, {'password': 'not-it-at-all'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json(), {'password': ['Password is incorrect.']})

    def test_export_is_a_download_of_the_callers_own_data(self):
        res = self.client.post(self.url, {'password': PASSWORD}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Disposition'], 'attachment; filename="bridgesign-data.json"')
        self.assertEqual(res['Cache-Control'], 'no-store')
        body = res.content.decode('utf-8')
        payload = json.loads(body)
        self.assertEqual(payload['account']['id'], self.ada.pk)
        self.assertIn('hello ben', body)
        self.assertNotIn('ben only words', body)

    def test_export_requires_post_and_sign_in(self):
        self.assertEqual(self.client.get(self.url).status_code, 405)
        self.client.credentials()
        self.assertEqual(self.client.post(self.url, {'password': PASSWORD}, format='json').status_code, 401)

