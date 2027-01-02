from django.urls import path

from ai_bridge.consumers import CaptionConsumer
from chat.consumers import ChatConsumer, InboxConsumer

websocket_urlpatterns = [
    path('ws/inbox/', InboxConsumer.as_asgi()),
    path('ws/chat/<int:conversation_id>/', ChatConsumer.as_asgi()),
    path('ws/calls/<int:call_id>/captions/', CaptionConsumer.as_asgi()),
]
