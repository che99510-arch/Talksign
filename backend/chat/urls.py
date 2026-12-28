from django.urls import path

from .views import (
    ConversationDetailView,
    ConversationListView,
    ConversationMemberView,
    ConversationMembersView,
    ConversationReadView,
    MessageDetailView,
    MessageListView,
    MessageMediaView,
    MessageSearchView,
)

urlpatterns = [
    path('conversations/', ConversationListView.as_view(), name='conversation-list'),
    path('conversations/<int:pk>/', ConversationDetailView.as_view(), name='conversation-detail'),
    path('conversations/<int:pk>/members/', ConversationMembersView.as_view(), name='conversation-members'),
    path(
        'conversations/<int:pk>/members/<int:user_id>/',
        ConversationMemberView.as_view(),
        name='conversation-member',
    ),
    path('conversations/<int:pk>/messages/', MessageListView.as_view(), name='message-list'),
    path('conversations/<int:pk>/messages/search/', MessageSearchView.as_view(), name='message-search'),
    path('conversations/<int:pk>/read/', ConversationReadView.as_view(), name='conversation-read'),
    path('messages/<int:pk>/', MessageDetailView.as_view(), name='message-detail'),
    path('messages/<int:pk>/media/', MessageMediaView.as_view(), name='message-media'),
]
