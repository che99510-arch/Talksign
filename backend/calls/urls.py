from django.urls import path

from .views import (
    CallActionView,
    CallDetailView,
    CallListView,
    CallMediaTokenView,
    GroupCallActionView,
    GroupCallDetailView,
    GroupCallListView,
    GroupCallMediaTokenView,
    CallInterpreterView,
    InterpreterActionView,
)

urlpatterns = [
    path('', CallListView.as_view(), name='call-list'),
    path('<int:pk>/', CallDetailView.as_view(), name='call-detail'),
    path('<int:pk>/media-token/', CallMediaTokenView.as_view(), name='call-media-token'),
    path('<int:pk>/answer/', CallActionView.as_view(action='answer'), name='call-answer'),
    path('<int:pk>/decline/', CallActionView.as_view(action='decline'), name='call-decline'),
    path('<int:pk>/end/', CallActionView.as_view(action='end'), name='call-end'),
    path('<int:pk>/interpreter/', CallInterpreterView.as_view(), name='call-interpreter'),
    path('interpreter/<int:pk>/accept/', InterpreterActionView.as_view(action='accept'), name='interpreter-accept'),
    path('interpreter/<int:pk>/decline/', InterpreterActionView.as_view(action='decline'), name='interpreter-decline'),
    path('interpreter/<int:pk>/close/', InterpreterActionView.as_view(action='close'), name='interpreter-close'),
    path('group/', GroupCallListView.as_view(), name='group-call-list'),
    path('group/<int:pk>/', GroupCallDetailView.as_view(), name='group-call-detail'),
    path('group/<int:pk>/join/', GroupCallActionView.as_view(action='join'), name='group-call-join'),
    path('group/<int:pk>/leave/', GroupCallActionView.as_view(action='leave'), name='group-call-leave'),
    path('group/<int:pk>/media-token/', GroupCallMediaTokenView.as_view(), name='group-call-media-token'),
]
