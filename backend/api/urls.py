from django.urls import path
from rest_framework_simplejwt.views import TokenBlacklistView, TokenRefreshView

from .views import (
    ApiLoginView,
    ApiMeView,
    ApiProfilePictureView,
    ApiRegisterView,
    ApiUsernameCheckView,
    EmailLoginView,
    EmailRegisterView,
    FeedbackView,
    HealthView,
    CurrentUserView,
    OTPRequestView,
    OTPVerifyView,
    ProfileSetupView,
    TextToSignView,
)

urlpatterns = [
    path('health', HealthView.as_view(), name='health'),

    # Communication-profile auth
    path('api/auth/register/', ApiRegisterView.as_view(), name='api-register'),
    path('api/auth/login/', ApiLoginView.as_view(), name='api-login'),
    path('api/auth/token/refresh/', TokenRefreshView.as_view(), name='api-token-refresh'),
    path('api/auth/token/blacklist/', TokenBlacklistView.as_view(), name='api-token-blacklist'),
    path('api/auth/me/', ApiMeView.as_view(), name='api-me'),
    path('api/auth/me/picture/', ApiProfilePictureView.as_view(), name='api-profile-picture'),
    path('api/auth/username/check/', ApiUsernameCheckView.as_view(), name='api-username-check'),

    # OTP authentication (primary flow)
    path('v1/auth/otp/request', OTPRequestView.as_view(), name='otp-request'),
    path('v1/auth/otp/verify', OTPVerifyView.as_view(), name='otp-verify'),
    path('v1/auth/profile/setup', ProfileSetupView.as_view(), name='profile-setup'),

    # Current user
    path('v1/auth/me', CurrentUserView.as_view(), name='auth-me'),

    # Legacy email/password (migration window only)
    path('v1/auth/login', EmailLoginView.as_view(), name='auth-login'),
    path('v1/auth/register', EmailRegisterView.as_view(), name='auth-register'),

    # Features
    path('v1/translate/text-to-sign', TextToSignView.as_view(), name='text-to-sign'),
    path('v1/feedback', FeedbackView.as_view(), name='feedback'),
]
