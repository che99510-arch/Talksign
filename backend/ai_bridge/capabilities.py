from pathlib import Path

from django.conf import settings

from .models import SignClip


def sign_practice_ready():
    model = settings.SIGN_PRACTICE_MODEL_PATH
    return bool(model and settings.SIGN_PRACTICE_LICENSE and Path(model).is_file())


def capabilities():
    practice = sign_practice_ready()
    return [
        {
            'id': 'text_to_sign',
            'label': 'Text to sign',
            'tier': 'verified',
            'available': SignClip.objects.filter(verified=True).exists(),
            'summary': 'Plays only sign clips approved by Deaf reviewers. Words without an approved clip are listed as not available.',
        },
        {
            'id': 'interpreter',
            'label': 'Human interpreter',
            'tier': 'human',
            'available': True,
            'summary': 'A qualified interpreter joins only after both people on the call agree. BridgeSign staff connect the interpreter, so wait times vary.',
        },
        {
            'id': 'speech_captions',
            'label': 'Live captions',
            'tier': 'automatic',
            'available': bool(settings.STT_PROVIDER),
            'summary': 'Automatic captions can miss or mix up words. Do not rely on them for medical, legal, or emergency information.',
        },
        {
            'id': 'sign_recognition',
            'label': 'Camera sign recognition',
            'tier': 'unavailable',
            'available': False,
            'summary': 'Not in this version. BridgeSign does not read signs from the camera.',
        },
        {
            'id': 'sign_practice',
            'label': 'Practice a sign',
            'tier': 'automatic',
            'available': practice,
            'summary': (
                'Practise fingerspelling letters with your camera, except j and z. Video stays on this device. It can be wrong, and it is not for communication.'
                if practice
                else 'Not available yet. It needs a recognizer whose license has been confirmed.'
            ),
        },
    ]
