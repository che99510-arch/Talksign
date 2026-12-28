MB = 1024 * 1024

SIGN_VIDEO_TYPES = frozenset({'video/mp4', 'video/webm'})
VOICE_NOTE_TYPES = frozenset({'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'video/mp4', 'video/webm'})

EXTENSIONS = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'audio/mp4': '.m4a',
    'audio/mpeg': '.mp3',
    'audio/wav': '.wav',
    'audio/ogg': '.ogg',
}


class UploadRejected(ValueError):
    pass


def sniff_mime(head):
    if head.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if head.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if head[:4] == b'RIFF' and head[8:12] == b'WEBP':
        return 'image/webp'
    if head[:4] == b'RIFF' and head[8:12] == b'WAVE':
        return 'audio/wav'
    if head[:4] == b'OggS':
        return 'audio/ogg'
    if head[:3] == b'ID3' or head[:2] in (b'\xff\xfb', b'\xff\xf3', b'\xff\xf2'):
        return 'audio/mpeg'
    if head[4:8] == b'ftyp':
        return 'audio/mp4' if head[8:12] in (b'M4A ', b'M4B ') else 'video/mp4'
    if head[:4] == b'\x1a\x45\xdf\xa3':
        return 'video/webm'
    return None


def validate_media_upload(uploaded, allowed_types, max_bytes):
    if not uploaded.size:
        raise UploadRejected('The file is empty.')
    if uploaded.size > max_bytes:
        raise UploadRejected(f'File must be {max_bytes // MB} MB or smaller.')
    uploaded.seek(0)
    mime = sniff_mime(uploaded.read(64))
    uploaded.seek(0)
    if mime not in allowed_types:
        raise UploadRejected('Unsupported file type.')
    return mime
