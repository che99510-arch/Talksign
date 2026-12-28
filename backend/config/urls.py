from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from accounts.views import AccountDeleteWebView
from common.views import HealthView, PrivacyPolicyView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('health', HealthView.as_view(), name='health'),
    path('privacy/', PrivacyPolicyView.as_view(), name='privacy'),
    path('delete-account/', AccountDeleteWebView.as_view(), name='delete-account'),
    path('api/auth/', include('accounts.urls')),
    path('api/chat/', include('chat.urls')),
    path('api/calls/', include('calls.urls')),
    path('api/ai/', include('ai_bridge.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
