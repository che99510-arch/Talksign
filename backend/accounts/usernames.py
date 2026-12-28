import re

from .models import Profile

USERNAME_PATTERN = re.compile(r'^[a-z0-9_]{3,30}$')
USERNAME_RULE_MESSAGE = 'Use 3 to 30 letters, numbers or underscores.'


def normalize_username(value):
    return (value or '').strip().lstrip('@').lower()


def username_problem(username, exclude_pk=None):
    if not USERNAME_PATTERN.match(username):
        return USERNAME_RULE_MESSAGE
    taken = Profile.objects.filter(username=username)
    if exclude_pk is not None:
        taken = taken.exclude(pk=exclude_pk)
    if taken.exists():
        return 'That username is already taken.'
    return None
