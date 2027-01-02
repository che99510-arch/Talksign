import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections

from chat.expiry import expire_due_messages


class Command(BaseCommand):
    help = 'Deletes disappearing messages once their timer runs out, on a fixed interval.'

    def add_arguments(self, parser):
        parser.add_argument('--interval', type=float, default=30.0, help='Seconds between sweeps.')
        parser.add_argument('--once', action='store_true', help='Run one sweep and exit.')

    def handle(self, *args, **options):
        if not settings.REDIS_URL:
            raise CommandError('Set REDIS_URL: deletions reach open chats only through Redis.')
        while True:
            close_old_connections()
            expire_due_messages()
            if options['once']:
                return
            time.sleep(options['interval'])
