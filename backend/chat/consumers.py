from channels.db import database_sync_to_async

from common.realtime import room_group, user_group
from common.ws import FORBIDDEN, FRAME_BURST, FRAMES_PER_SECOND, AuthenticatedJsonConsumer, FrameBudget

from . import presence
from .expiry import unexpired_q
from .history import history_cutoff
from .models import Message, Participant
from .serializers import hide_voters, reply_preview

INDICATORS = {'typing', 'signing'}
MESSAGE_SCOPED_EVENTS = {'message.reactions', 'poll.updated'}


class InboxConsumer(AuthenticatedJsonConsumer):
    async def session_started(self):
        await self.join_group(user_group(self.user.pk))
        self.presence_user = self.user.pk
        await database_sync_to_async(presence.connected)(self.user.pk)
        return True

    async def disconnect(self, code):
        await super().disconnect(code)
        if getattr(self, 'presence_user', None) is not None:
            await database_sync_to_async(presence.disconnected)(self.presence_user)

    async def realtime_event(self, event):
        await self.send_json({'type': event['event'], 'data': event['data']})


class ChatConsumer(AuthenticatedJsonConsumer):
    async def session_started(self):
        self.conversation_id = self.scope['url_route']['kwargs']['conversation_id']
        if not await self._is_participant(self.user.pk, self.conversation_id):
            await self.close(code=FORBIDDEN)
            return False
        self.room = room_group(self.conversation_id)
        self.frame_budget = FrameBudget(FRAME_BURST, FRAMES_PER_SECOND)
        await self.join_group(self.room)
        self.presence_user = self.user.pk
        await database_sync_to_async(presence.connected)(self.user.pk)
        return True

    async def disconnect(self, code):
        await super().disconnect(code)
        if getattr(self, 'presence_user', None) is not None:
            await database_sync_to_async(presence.disconnected)(self.presence_user)

    async def handle_frame(self, content):
        if not self.frame_budget.take():
            return
        if not isinstance(content, dict) or content.get('type') not in INDICATORS:
            return
        if not isinstance(content.get('active'), bool):
            return
        if not await self._is_participant(self.user.pk, self.conversation_id):
            await self.close(code=FORBIDDEN)
            return
        await self.channel_layer.group_send(self.room, {
            'type': 'realtime.event',
            'event': content['type'],
            'data': {'user_id': self.user.pk, 'active': content['active']},
            'sender_channel': self.channel_name,
        })

    async def realtime_event(self, event):
        if event.get('sender_channel') == self.channel_name:
            return
        if not await self._is_participant(self.user.pk, self.conversation_id):
            await self.close(code=FORBIDDEN)
            return
        data = event['data']
        if event['event'] in MESSAGE_SCOPED_EVENTS and not await self._can_see_message(data['id']):
            return
        if event['event'] == 'message.created':
            reply = await self._visible_reply(data['reply_to_id'])
            data = {
                **data,
                'mine': data['sender_id'] == self.user.pk,
                'reply_to_id': reply.pk if reply else None,
                'reply_to': reply_preview(reply),
            }
        if event['event'] == 'poll.updated':
            data = {**data, 'poll': hide_voters(data['poll'], self.user.pk)}
        await self.send_json({'type': event['event'], 'data': data})

    @database_sync_to_async
    def _is_participant(self, user_id, conversation_id):
        return Participant.objects.filter(conversation_id=conversation_id, user_id=user_id).exists()

    @database_sync_to_async
    def _can_see_message(self, message_id):
        return Message.objects.filter(
            pk=message_id,
            conversation_id=self.conversation_id,
            id__gt=history_cutoff(self.user.pk),
        ).filter(unexpired_q()).exists()

    @database_sync_to_async
    def _visible_reply(self, reply_to_id):
        if reply_to_id is None:
            return None
        return Message.objects.filter(
            pk=reply_to_id,
            conversation_id=self.conversation_id,
            id__gt=history_cutoff(self.user.pk),
        ).filter(unexpired_q()).first()
