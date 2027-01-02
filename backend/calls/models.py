from datetime import timedelta

from django.conf import settings
from django.db import models
from django.db import transaction
from django.db.models import Count, Q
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
            self.save(update_fields=['status', 'ended_at', 'duration_seconds'])
            self.interpreter_requests.filter(status__in=InterpreterRequest.UNSETTLED).update(
                status=InterpreterRequest.Status.CANCELLED,
                closed_at=now,
            )
            self.interpreter_requests.filter(status=InterpreterRequest.Status.CONNECTED).update(
                status=InterpreterRequest.Status.CLOSED,
                closed_at=now,
            )
            return
        else:
            raise CallActionRejected('This call has already finished.')
        self.save(update_fields=['status', 'ended_at', 'duration_seconds'])


class InterpreterRequest(models.Model):
    class Status(models.TextChoices):
        AWAITING_CONSENT = 'awaiting_consent', 'Waiting for the other person to agree'
        QUEUED = 'queued', 'Looking for an interpreter'
        CONNECTED = 'connected', 'Interpreter connected'
        DECLINED = 'declined', 'Declined'
        CANCELLED = 'cancelled', 'Cancelled'
        CLOSED = 'closed', 'Closed'

    UNSETTLED = (Status.AWAITING_CONSENT, Status.QUEUED)
    OPEN = (Status.AWAITING_CONSENT, Status.QUEUED, Status.CONNECTED)

    call = models.ForeignKey(CallLog, on_delete=models.CASCADE, related_name='interpreter_requests')
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='interpreter_requests',
    )
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.AWAITING_CONSENT)
    created_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)
    connected_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [models.Index(fields=['call', 'status'])]

    @classmethod
    def request_for(cls, call, user):
        with transaction.atomic():
            CallLog.objects.select_for_update().get(pk=call.pk)
            if user.pk not in (call.caller_id, call.callee_id):
                raise CallActionRejected('You are not part of this call.', 403)
            if call.status != CallLog.Status.ACTIVE:
                raise CallActionRejected('An interpreter can only join an active call.')
            if call.interpreter_requests.filter(status__in=cls.OPEN).exists():
                raise CallActionRejected('An interpreter is already requested for this call.')
            return cls.objects.create(call=call, requested_by=user)

    def accept(self, user):
        self._check_responder(user)
        self.status = self.Status.QUEUED
        self.responded_at = timezone.now()
        self.save(update_fields=['status', 'responded_at'])

    def decline(self, user):
        self._check_responder(user)
        now = timezone.now()
        self.status = self.Status.DECLINED
        self.responded_at = now
        self.closed_at = now
        self.save(update_fields=['status', 'responded_at', 'closed_at'])

    def close(self, user):
        if user.pk not in (self.call.caller_id, self.call.callee_id):
            raise CallActionRejected('You are not part of this call.', 403)
        if self.status not in self.OPEN:
            raise CallActionRejected('This interpreter request is already closed.')
        self.settle()

    def settle(self):
        self.status = self.Status.CANCELLED if self.status in self.UNSETTLED else self.Status.CLOSED
        self.closed_at = timezone.now()
        self.save(update_fields=['status', 'closed_at'])

    def mark_connected(self):
        if self.status != self.Status.QUEUED:
            raise CallActionRejected('Only a queued request can be connected.')
        self.status = self.Status.CONNECTED
        self.connected_at = timezone.now()
        self.save(update_fields=['status', 'connected_at'])

    def _check_responder(self, user):
        if user.pk not in (self.call.caller_id, self.call.callee_id) or user.pk == self.requested_by_id:
            raise CallActionRejected('Only the other person on this call can agree or decline.', 403)
        if self.status != self.Status.AWAITING_CONSENT:
            raise CallActionRejected('This request is no longer waiting for an answer.')
        if self.call.status != CallLog.Status.ACTIVE:
            raise CallActionRejected('This call has ended.')


GROUP_CALL_MAX_PARTICIPANTS = 8


class GroupCall(models.Model):
    class Status(models.TextChoices):
        ACTIVE = 'active', 'Active'
        ENDED = 'ended', 'Ended'

    conversation = models.ForeignKey('chat.Conversation', on_delete=models.CASCADE, related_name='group_calls')
    started_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='group_calls_started',
    )
    media = models.CharField(max_length=8, choices=CallLog.Media.choices, default=CallLog.Media.AUDIO)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [models.Index(fields=['conversation', 'status'])]

    def live_participants(self):
        return self.participants.filter(left_at__isnull=True).select_related('user__profile').order_by('joined_at', 'id')

    def is_live_for(self, user):
        return self.participants.filter(user=user, left_at__isnull=True).exists()

    def join(self, user):
        if self.status != self.Status.ACTIVE:
            raise CallActionRejected('This group call has ended.')
        if user_on_call(user, except_group_call=self):
            raise CallActionRejected('You are already on a call.')
        if self.is_live_for(user):
            return
        if self.participants.filter(left_at__isnull=True).count() >= GROUP_CALL_MAX_PARTICIPANTS:
            raise CallActionRejected('This group call is full.')
        participant, created = GroupCallParticipant.objects.get_or_create(call=self, user=user)
        if not created:
            participant.left_at = None
            participant.joined_at = timezone.now()
            participant.save(update_fields=['left_at', 'joined_at'])

    def leave(self, user):
        participant = self.participants.filter(user=user, left_at__isnull=True).first()
        if participant is None:
            raise CallActionRejected('You are not on this call.')
        now = timezone.now()
        participant.left_at = now
        participant.save(update_fields=['left_at'])
        if not self.participants.filter(left_at__isnull=True).exists():
            self.status = self.Status.ENDED
            self.ended_at = now
            self.save(update_fields=['status', 'ended_at'])

    @classmethod
    def expire_alone(cls, now=None):
        now = now or timezone.now()
        cutoff = now - timedelta(seconds=settings.GROUP_CALL_ALONE_SECONDS)
        candidates = (
            cls.objects.filter(status=cls.Status.ACTIVE)
            .annotate(live=Count('participants', filter=Q(participants__left_at__isnull=True)))
            .filter(live=1)
        )
        ended = []
        for call in candidates:
            participants = list(call.participants.all())
            alone_since = max(p.left_at or p.joined_at for p in participants)
            if alone_since > cutoff:
                continue
            with transaction.atomic():
                updated = cls.objects.filter(pk=call.pk, status=cls.Status.ACTIVE).update(
                    status=cls.Status.ENDED,
                    ended_at=now,
                )
                if not updated:
                    continue
                call.participants.filter(left_at__isnull=True).update(left_at=now)
            call.refresh_from_db()
            ended.append(call)
        return ended


class GroupCallParticipant(models.Model):
    call = models.ForeignKey(GroupCall, on_delete=models.CASCADE, related_name='participants')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='group_call_participations',
    )
    joined_at = models.DateTimeField(default=timezone.now)
    left_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['call', 'user'], name='unique_group_call_participant'),
        ]


def user_on_call(user, *, except_group_call=None):
    if CallLog.objects.filter(Q(caller=user) | Q(callee=user), status__in=CallLog.ONGOING).exists():
        return True
    live = GroupCallParticipant.objects.filter(
        user=user,
        left_at__isnull=True,
        call__status=GroupCall.Status.ACTIVE,
    )
    if except_group_call is not None:
        live = live.exclude(call=except_group_call)
    return live.exists()
