import random
import secrets
from datetime import datetime, timedelta, timezone as dt_timezone

from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException, PermissionDenied

from common.images import ImageRejected, process_profile_photo
from common.realtime import publish_room, publish_user

from .models import DISAPPEARING_TIMERS, Conversation, JoinRequest, Message, Participant
from .serializers import message_event_payload

GROUP_MAX_MEMBERS = 1024
MUTE_FOREVER = datetime(9999, 12, 31, tzinfo=dt_timezone.utc)
MUTE_DURATIONS = {
    '8h': timedelta(hours=8),
    '1w': timedelta(weeks=1),
    'always': None,
    'off': None,
}
SETTING_MESSAGES = {
    'edit_info_admins_only': (
        '{name} limited editing group info to admins',
        '{name} let all members edit group info',
    ),
    'send_admins_only': (
        '{name} limited sending messages to admins',
        '{name} let all members send messages',
    ),
    'add_admins_only': (
        '{name} limited adding members to admins',
        '{name} let all members add members',
    ),
    'invite_admins_only': (
        '{name} limited invite links to admins',
        '{name} let all members share invite links',
    ),
    'approve_new_members': (
        '{name} turned on admin approval for new members',
        '{name} turned off admin approval for new members',
    ),
}


class GroupRuleError(APIException):
    status_code = status.HTTP_400_BAD_REQUEST


def display_name(user):
    profile = user.profile
    return profile.display_name or profile.full_name or profile.username or 'A member'


def my_participant(conversation, user):
    return conversation.participants.filter(user=user).first()


def is_admin(participant):
    return participant is not None and participant.is_admin


def require_admin(participant, message):
    if not is_admin(participant):
        raise PermissionDenied(message)


def require_info_editor(conversation, participant):
    if conversation.edit_info_admins_only and not is_admin(participant):
        raise PermissionDenied('Only admins can change the group info.')


def latest_message_id(conversation):
    return conversation.messages.aggregate(latest=Max('id'))['latest'] or 0


def publish_changed(conversation, extra_user_ids=()):
    user_ids = set(conversation.participants.values_list('user_id', flat=True)) | set(extra_user_ids)
    for user_id in user_ids:
        publish_user(user_id, 'conversation.updated', {'conversation_id': conversation.pk})


def post_system_message(conversation, actor, text):
    message = Message.objects.create(
        conversation=conversation,
        sender=actor,
        kind=Message.Kind.SYSTEM,
        body=text[:2000],
    )
    conversation.save(update_fields=['updated_at'])
    publish_room(conversation.pk, 'message.created', message_event_payload(message))
    return message


def set_disappearing(conversation, actor, participant, seconds):
    if conversation.kind == Conversation.Kind.GROUP:
        require_admin(participant, 'Only admins can change disappearing messages.')
    if seconds == conversation.disappearing_seconds:
        return
    name = display_name(actor)
    with transaction.atomic():
        conversation.disappearing_seconds = seconds
        conversation.save(update_fields=['disappearing_seconds', 'updated_at'])
        if seconds:
            text = f'{name} turned on disappearing messages. New messages disappear after {DISAPPEARING_TIMERS[seconds]}.'
        else:
            text = f'{name} turned off disappearing messages.'
        post_system_message(conversation, actor, text)
        publish_changed(conversation)


def ensure_admin(conversation):
    if conversation.participants.filter(is_admin=True).exists():
        return
    candidates = list(conversation.participants.select_related('user__profile'))
    if not candidates:
        return
    chosen = random.choice(candidates)
    chosen.is_admin = True
    chosen.save(update_fields=['is_admin'])
    post_system_message(conversation, chosen.user, f'{display_name(chosen.user)} is now an admin')


def admit(conversation, user, actor, text):
    with transaction.atomic():
        Participant.objects.create(
            conversation=conversation,
            user=user,
            history_start_id=latest_message_id(conversation),
        )
        post_system_message(conversation, actor, text)
        publish_changed(conversation)


def ensure_capacity(conversation, incoming):
    count = conversation.participants.count()
    if count + incoming > GROUP_MAX_MEMBERS:
        raise GroupRuleError(f'A group can have at most {GROUP_MAX_MEMBERS} members.')


def create_group(conversation, creator, member_ids):
    with transaction.atomic():
        Participant.objects.bulk_create(
            [Participant(conversation=conversation, user=creator, is_admin=True)]
            + [Participant(conversation=conversation, user_id=uid) for uid in member_ids]
        )
        post_system_message(conversation, creator, f'{display_name(creator)} created the group')
        publish_changed(conversation)


def add_people(conversation, actor, actor_participant, user_ids):
    existing = set(conversation.participants.values_list('user_id', flat=True))
    new_ids = [uid for uid in dict.fromkeys(user_ids) if uid not in existing]
    if not new_ids:
        return 0, 0
    if conversation.add_admins_only and not is_admin(actor_participant):
        raise PermissionDenied('Only admins can add members to this group.')

    if conversation.approve_new_members and not is_admin(actor_participant):
        with transaction.atomic():
            JoinRequest.objects.bulk_create(
                [JoinRequest(conversation=conversation, user_id=uid, added_by=actor) for uid in new_ids],
                ignore_conflicts=True,
            )
        publish_changed(conversation)
        return 0, len(new_ids)

    ensure_capacity(conversation, len(new_ids))
    with transaction.atomic():
        history_start = latest_message_id(conversation)
        Participant.objects.bulk_create(
            [
                Participant(conversation=conversation, user_id=uid, history_start_id=history_start)
                for uid in new_ids
            ],
            ignore_conflicts=True,
        )
        if len(new_ids) == 1:
            target = conversation.participants.select_related('user__profile').get(user_id=new_ids[0])
            text = f'{display_name(actor)} added {display_name(target.user)}'
        else:
            text = f'{display_name(actor)} added {len(new_ids)} people'
        post_system_message(conversation, actor, text)
        publish_changed(conversation)
    return len(new_ids), 0


def remove_member(conversation, actor, actor_participant, target_user_id):
    require_admin(actor_participant, 'Only admins can remove members.')
    target = conversation.participants.select_related('user__profile').filter(user_id=target_user_id).first()
    if target is None:
        return False
    if conversation.created_by_id == target.user_id:
        raise PermissionDenied('The group creator cannot be removed.')
    if target.is_admin:
        raise PermissionDenied('Dismiss this admin before removing them.')

    with transaction.atomic():
        target.delete()
        post_system_message(
            conversation,
            actor,
            f'{display_name(actor)} removed {display_name(target.user)}',
        )
        publish_changed(conversation, extra_user_ids=[target_user_id])
    return True


def leave_group(conversation, user):
    conversation_id = conversation.pk
    with transaction.atomic():
        Participant.objects.filter(conversation=conversation, user=user).delete()
        if conversation.created_by_id == user.pk:
            conversation.created_by = None
            conversation.save(update_fields=['created_by'])
        if conversation.participants.exists():
            post_system_message(conversation, user, f'{display_name(user)} left')
            ensure_admin(conversation)
            publish_changed(conversation, extra_user_ids=[user.pk])
        else:
            conversation.delete()
            publish_user(user.pk, 'conversation.updated', {'conversation_id': conversation_id})


def set_admin(conversation, actor, actor_participant, target_user_id, promote):
    require_admin(actor_participant, 'Only admins can change admins.')
    target = conversation.participants.select_related('user__profile').filter(user_id=target_user_id).first()
    if target is None:
        return False
    if promote == target.is_admin:
        return True
    if not promote and conversation.created_by_id == target.user_id:
        raise PermissionDenied('The group creator stays an admin.')

    target_name = display_name(target.user)
    actor_name = display_name(actor)
    with transaction.atomic():
        target.is_admin = promote
        target.save(update_fields=['is_admin'])
        text = f'{actor_name} made {target_name} an admin' if promote else f'{actor_name} dismissed {target_name} as admin'
        post_system_message(conversation, actor, text)
        if not promote:
            ensure_admin(conversation)
        publish_changed(conversation)
    return True


def update_settings(conversation, actor, actor_participant, data):
    settings_changed = {}
    for field in SETTING_MESSAGES:
        if field in data and data[field] != getattr(conversation, field):
            settings_changed[field] = data[field]
    info_changed = 'title' in data or 'description' in data
    if settings_changed:
        require_admin(actor_participant, 'Only admins can change group settings.')
    if info_changed:
        require_info_editor(conversation, actor_participant)

    name = display_name(actor)
    with transaction.atomic():
        if 'title' in data and data['title'] != conversation.title:
            conversation.title = data['title']
            post_system_message(conversation, actor, f'{name} changed the group name to "{data["title"]}"')
        if 'description' in data and data['description'] != conversation.description:
            conversation.description = data['description']
            text = (
                f'{name} changed the group description' if data['description']
                else f'{name} removed the group description'
            )
            post_system_message(conversation, actor, text)
        for field, value in settings_changed.items():
            setattr(conversation, field, value)
            template = SETTING_MESSAGES[field][0 if value else 1]
            post_system_message(conversation, actor, template.format(name=name))
        conversation.save()
        publish_changed(conversation)


def set_icon(conversation, actor, actor_participant, uploaded):
    require_info_editor(conversation, actor_participant)
    try:
        content = process_profile_photo(uploaded)
    except ImageRejected as exc:
        raise GroupRuleError(str(exc))
    previous = conversation.icon.name
    conversation.icon.save('icon.jpg', content, save=False)
    with transaction.atomic():
        conversation.save(update_fields=['icon', 'updated_at'])
        post_system_message(conversation, actor, f'{display_name(actor)} changed the group icon')
        publish_changed(conversation)
    if previous and previous != conversation.icon.name:
        conversation.icon.storage.delete(previous)


def clear_icon(conversation, actor, actor_participant):
    require_info_editor(conversation, actor_participant)
    if not conversation.icon:
        return
    previous = conversation.icon
    with transaction.atomic():
        conversation.icon = None
        conversation.save(update_fields=['icon', 'updated_at'])
        post_system_message(conversation, actor, f'{display_name(actor)} removed the group icon')
        publish_changed(conversation)
    previous.storage.delete(previous.name)


def ensure_invite_code(conversation):
    if not conversation.invite_code:
        conversation.invite_code = secrets.token_urlsafe(16)
        conversation.save(update_fields=['invite_code'])
    return conversation.invite_code


def reset_invite_code(conversation):
    conversation.invite_code = secrets.token_urlsafe(16)
    conversation.save(update_fields=['invite_code'])
    return conversation.invite_code


def join_by_invite(conversation, user):
    if conversation.participants.filter(user=user).exists():
        return 'member'
    if conversation.approve_new_members:
        ensure_capacity(conversation, 1)
        JoinRequest.objects.get_or_create(conversation=conversation, user=user)
        publish_changed(conversation)
        return 'requested'
    ensure_capacity(conversation, 1)
    admit(conversation, user, user, f'{display_name(user)} joined using the invite link')
    return 'joined'


def approve_request(conversation, actor, actor_participant, user_id):
    require_admin(actor_participant, 'Only admins can approve requests.')
    request = conversation.join_requests.filter(user_id=user_id).first()
    if request is None:
        return False
    if conversation.participants.filter(user_id=user_id).exists():
        request.delete()
        return True
    ensure_capacity(conversation, 1)
    with transaction.atomic():
        request.delete()
        admit(
            conversation,
            request.user,
            actor,
            f'{display_name(actor)} approved {display_name(request.user)}',
        )
    return True


def deny_request(conversation, actor_participant, user_id):
    require_admin(actor_participant, 'Only admins can deny requests.')
    deleted, _ = conversation.join_requests.filter(user_id=user_id).delete()
    return deleted > 0


def mute_until(duration):
    if duration == 'always':
        return MUTE_FOREVER
    if duration == 'off':
        return None
    return timezone.now() + MUTE_DURATIONS[duration]
