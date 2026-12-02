import re

from django.core.exceptions import ValidationError


def normalize_phone(value):
    if not isinstance(value, str) or not value.strip():
        return None
    phone = re.sub(r'[\s().-]', '', value.strip())
    if not re.fullmatch(r'\+\d{7,15}', phone):
        raise ValidationError('Enter a valid phone number including country code (e.g. +447911123456).')
    return phone
