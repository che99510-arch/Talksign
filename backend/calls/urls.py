from django.urls import path

from .views import CallActionView, CallDetailView, CallListView, CallMediaTokenView

urlpatterns = [
    path('', CallListView.as_view(), name='call-list'),
    path('<int:pk>/', CallDetailView.as_view(), name='call-detail'),
    path('<int:pk>/media-token/', CallMediaTokenView.as_view(), name='call-media-token'),
    path('<int:pk>/answer/', CallActionView.as_view(action='answer'), name='call-answer'),
    path('<int:pk>/decline/', CallActionView.as_view(action='decline'), name='call-decline'),
    path('<int:pk>/end/', CallActionView.as_view(action='end'), name='call-end'),
]
