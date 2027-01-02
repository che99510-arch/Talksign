from django.db.models import Q
from django.utils import timezone

from ai_bridge.models import SignFeedback
from calls.models import CallLog
from chat.expiry import unexpired_q
from chat.models import Message, Participant

from .models import Profile, PushToken


def build_user_export(user):
    profile = Profile.objects.filter(user=user).first()
    return {
        'exported_at': timezone.now(),
        'account': {
            'id': user.pk,
            'email': user.email,
            'date_joined': user.date_joined,
        },
        'profile': _profile_data(profile),
        'push_tokens': [
            {'platform': token.platform, 'created_at': token.created_at}
            for token in PushToken.objects.filter(user=user).order_by('id')
        ],
        'conversations': [
            {
                'id': participation.conversation_id,
                'kind': participation.conversation.kind,
                'title': participation.conversation.title,
                'created_at': participation.conversation.created_at,
                'joined_at': participation.joined_at,
            }
            for participation in Participant.objects.filter(user=user)
            .select_related('conversation')
            .order_by('id')
        ],
        'messages_sent': [
            {
                'id': message.pk,
                'conversation_id': message.conversation_id,
                'kind': message.kind,
                'body': message.body,
                'mime_type': message.mime_type,
                'byte_size': message.byte_size,
                'duration_ms': message.duration_ms,
                'has_media_file': bool(message.media),
                'created_at': message.created_at,
            }
            for message in Message.objects.filter(sender=user).filter(unexpired_q()).order_by('id')
        ],
        'calls': [
            {
                'id': call.pk,
                'direction': 'outgoing' if call.caller_id == user.pk else 'incoming',
                'other_user_id': call.callee_id if call.caller_id == user.pk else call.caller_id,
                'status': call.status,
                'media': call.media,
                'created_at': call.created_at,
                'answered_at': call.answered_at,
                'ended_at': call.ended_at,
                'duration_seconds': call.duration_seconds,
            }
            for call in CallLog.objects.filter(Q(caller=user) | Q(callee=user)).order_by('id')
        ],
        'sign_feedback': [
            {
                'id': feedback.pk,
                'reference_text': feedback.reference_text,
                'predicted_text': feedback.predicted_text,
                'kind': feedback.kind,
                'model_version': feedback.model_version,
                'created_at': feedback.created_at,
            }
            for feedback in SignFeedback.objects.filter(user=user).order_by('id')
        ],
        'notes': [
            'Media files (photos, sign clips, voice notes) are not included; only their metadata is.',
            'Messages from other people are not included.',
        ],
    }


def _profile_data(profile):
    if profile is None:
        return None
    return {
        'full_name': profile.full_name,
        'display_name': profile.display_name,
        'username': profile.username,
        'phone_number': profile.phone_number,
        'discoverable': profile.discoverable,
        'comm_mode': profile.comm_mode,
        'preferred_language': profile.preferred_language,
        'sign_system': profile.sign_system,
        'accessibility_settings': profile.accessibility_settings,
        'onboarding_completed': profile.onboarding_completed,
        'tour_status': profile.tour_status,
        'sign_contribution_consent': profile.sign_contribution_consent,
        'sign_contribution_consent_at': profile.sign_contribution_consent_at,
        'has_profile_picture': bool(profile.profile_picture),
    }
