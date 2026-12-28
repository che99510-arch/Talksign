import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.core.serializers.json import DjangoJSONEncoder

from accounts.data_export import build_user_export
from accounts.models import User


class Command(BaseCommand):
    help = 'Write a JSON copy of one user’s account data for a verified data-access request.'

    def add_arguments(self, parser):
        parser.add_argument('email')
        parser.add_argument('--output', required=True, help='New file to write. Existing files are never overwritten.')

    def handle(self, *args, **options):
        user = User.objects.filter(email__iexact=options['email'].strip()).first()
        if user is None:
            raise CommandError('No account has that email address.')
        output = Path(options['output'])
        payload = json.dumps(build_user_export(user), cls=DjangoJSONEncoder, indent=2, ensure_ascii=False)
        try:
            with output.open('x', encoding='utf-8') as handle:
                handle.write(payload)
        except FileExistsError as error:
            raise CommandError(f'{output} already exists. Choose a new file name.') from error
        self.stdout.write(f'Wrote data export for user {user.pk} to {output}.')
