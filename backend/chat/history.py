from django.db.models import OuterRef, Subquery

from .models import Participant


def history_cutoff(user):
    return Subquery(
        Participant.objects.filter(conversation=OuterRef('conversation'), user=user).values('history_start_id')[:1]
    )
