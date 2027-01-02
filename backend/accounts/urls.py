from django.urls import path
from rest_framework_simplejwt.views import TokenBlacklistView, TokenRefreshView

from .views import (
    AccountDeleteView,
    AccountExportView,
    ContactSearchView,
    LoginView,
    MeView,
    ProfilePictureView,
    PushTokenView,
    RegisterView,
    UsernameCheckView,
)

urlpatterns = [
    path('register/', RegisterView.as_view(), name='auth-register'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('token/refresh/', TokenRefreshView.as_view(), name='auth-token-refresh'),
    path('token/blacklist/', TokenBlacklistView.as_view(), name='auth-token-blacklist'),
    path('me/', MeView.as_view(), name='auth-me'),
    path('me/picture/', ProfilePictureView.as_view(), name='auth-me-picture'),
    path('account/delete/', AccountDeleteView.as_view(), name='auth-account-delete'),
    path('account/export/', AccountExportView.as_view(), name='auth-account-export'),
    path('username/check/', UsernameCheckView.as_view(), name='auth-username-check'),
    path('contacts/search/', ContactSearchView.as_view(), name='auth-contacts-search'),
    path('push-tokens/', PushTokenView.as_view(), name='auth-push-tokens'),
]
