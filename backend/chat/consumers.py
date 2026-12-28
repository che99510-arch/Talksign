from channels.db import database_sync_to_async

from common.realtime import room_group, user_group
from common.ws import FORBIDDEN, FRAME_BURST, FRAMES_PER_SECOND, AuthenticatedJsonConsumer, FrameBudget

from . import presence
from .models import Participant

INDICATORS = {'typing', 'signing'}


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
        conversation_id = self.scope['url_route']['kwargs']['conversation_id']
        if not await self._is_participant(self.user.pk, conversation_id):
            await self.close(code=FORBIDDEN)
            return False
        self.room = room_group(conversation_id)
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
        await self.channel_layer.group_send(self.room, {
            'type': 'realtime.event',
            'event': content['type'],
            'data': {'user_id': self.user.pk, 'active': content['active']},
            'sender_channel': self.channel_name,
        })

    async def realtime_event(self, event):
        if event.get('sender_channel') == self.channel_name:
            return
        data = event['data']
        if event['event'] == 'message.created':
            data = {**data, 'mine': data['sender_id'] == self.user.pk}
        await self.send_json({'type': event['event'], 'data': data})

    @database_sync_to_async
    def _is_participant(self, user_id, conversation_id):
        return Participant.objects.filter(conversation_id=conversation_id, user_id=user_id).exists()
