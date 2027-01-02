import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections

from calls.views import expire_unanswered_calls


class Command(BaseCommand):
    help = 'Marks unanswered calls as missed and notifies both sides, on a fixed interval.'

    def add_arguments(self, parser):
        parser.add_argument('--interval', type=float, default=5.0, help='Seconds between sweeps.')
        parser.add_argument('--once', action='store_true', help='Run one sweep and exit.')

    def handle(self, *args, **options):
        if not settings.REDIS_URL:
            raise CommandError('Set REDIS_URL: missed-call updates reach the API process only through Redis.')
        while True:
            close_old_connections()
            expire_unanswered_calls()
            if options['once']:
                return
            time.sleep(options['interval'])
