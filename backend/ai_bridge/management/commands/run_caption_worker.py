import asyncio

from django.core.management.base import BaseCommand, CommandError

from calls.media import media_provider
from ai_bridge.caption_worker import CaptionWorker, load_engine


class Command(BaseCommand):
    help = 'Joins active call rooms as a hidden listener and streams speech captions over LiveKit data messages.'

    def handle(self, *args, **options):
        if media_provider() is None:
            raise CommandError('LiveKit is not configured: set LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET.')
        asyncio.run(self._run())

    async def _run(self):
        engine, reason = await load_engine()
        await CaptionWorker(engine, reason).run()
