from django.urls import path

from .views import CapabilitiesView, ClipMediaView, SignFeedbackView, TextToSignView

urlpatterns = [
    path('text-to-sign/', TextToSignView.as_view(), name='text-to-sign'),
    path('clips/<int:pk>/media/', ClipMediaView.as_view(), name='clip-media'),
    path('feedback/', SignFeedbackView.as_view(), name='sign-feedback'),
    path('capabilities/', CapabilitiesView.as_view(), name='capabilities'),
]
