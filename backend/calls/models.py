from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone


class CallActionRejected(Exception):
    def __init__(self, message, status_code=409):
        super().__init__(message)
        self.status_code = status_code


class CallLog(models.Model):
    class Status(models.TextChoices):
        RINGING = 'ringing', 'Ringing'
        ACTIVE = 'active', 'Active'
        DECLINED = 'declined', 'Declined'
        CANCELLED = 'cancelled', 'Cancelled'
        ENDED = 'ended', 'Ended'
        MISSED = 'missed', 'Missed'

    class Media(models.TextChoices):
        AUDIO = 'audio', 'Audio'
        VIDEO = 'video', 'Video'

    ONGOING = (Status.RINGING, Status.ACTIVE)

    caller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='calls_made',
    )
    callee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='calls_received',
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.RINGING)
    media = models.CharField(max_length=8, choices=Media.choices, default=Media.AUDIO)
    created_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    duration_seconds = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['caller', 'status']),
            models.Index(fields=['callee', 'status']),
        ]

    @classmethod
    def expire_unanswered(cls, now=None):
        now = now or timezone.now()
        cutoff = now - timedelta(seconds=settings.CALL_RING_TIMEOUT_SECONDS)
        stale_ids = list(
            cls.objects.filter(status=cls.Status.RINGING, created_at__lt=cutoff).values_list('pk', flat=True)
        )
        if not stale_ids:
            return []
        cls.objects.filter(pk__in=stale_ids, status=cls.Status.RINGING).update(
            status=cls.Status.MISSED,
            ended_at=now,
        )
        return list(
            cls.objects.filter(pk__in=stale_ids, status=cls.Status.MISSED).select_related('caller__profile', 'callee__profile')
        )

    def answer(self, user):
        if user.pk != self.callee_id:
            raise CallActionRejected('Only the person being called can answer.', 403)
        if self.status != self.Status.RINGING:
            raise CallActionRejected('This call is no longer ringing.')
        self.status = self.Status.ACTIVE
        self.answered_at = timezone.now()
        self.save(update_fields=['status', 'answered_at'])

    def decline(self, user):
        if user.pk != self.callee_id:
            raise CallActionRejected('Only the person being called can decline.', 403)
        if self.status != self.Status.RINGING:
            raise CallActionRejected('This call is no longer ringing.')
        self.status = self.Status.DECLINED
        self.ended_at = timezone.now()
        self.save(update_fields=['status', 'ended_at'])

    def end(self, user):
        if user.pk not in (self.caller_id, self.callee_id):
            raise CallActionRejected('You are not part of this call.', 403)
        now = timezone.now()
        if self.status == self.Status.RINGING and user.pk == self.caller_id:
            self.status = self.Status.CANCELLED
            self.ended_at = now
        elif self.status == self.Status.RINGING:
            raise CallActionRejected('Decline the call instead of ending it.')
        elif self.status == self.Status.ACTIVE:
            self.status = self.Status.ENDED
            self.ended_at = now
            self.duration_seconds = int((now - self.answered_at).total_seconds())
        else:
            raise CallActionRejected('This call has already finished.')
        self.save(update_fields=['status', 'ended_at', 'duration_seconds'])
