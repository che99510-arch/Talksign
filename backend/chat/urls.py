from django.urls import path

from .views import (
    ConversationListView,
    ConversationReadView,
    MessageDetailView,
    MessageListView,
    MessageMediaView,
    MessageSearchView,
)

urlpatterns = [
    path('conversations/', ConversationListView.as_view(), name='conversation-list'),
    path('conversations/<int:pk>/messages/', MessageListView.as_view(), name='message-list'),
    path('conversations/<int:pk>/messages/search/', MessageSearchView.as_view(), name='message-search'),
    path('conversations/<int:pk>/read/', ConversationReadView.as_view(), name='conversation-read'),
    path('messages/<int:pk>/', MessageDetailView.as_view(), name='message-detail'),
    path('messages/<int:pk>/media/', MessageMediaView.as_view(), name='message-media'),
]
