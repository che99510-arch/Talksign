import markdown
from django.conf import settings
from django.db import OperationalError, connection
from django.shortcuts import render
from django.views import View
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, _request):
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
        except OperationalError:
            return Response({'ok': False, 'database': False}, status=503)
        return Response({'ok': True})


class PrivacyPolicyView(View):
    def get(self, request):
        source = (settings.BASE_DIR.parent / 'docs' / 'PRIVACY_POLICY.md').read_text(encoding='utf-8')
        body = markdown.markdown(source, extensions=['sane_lists'])
        return render(request, 'common/privacy.html', {'body': body})
