from io import BytesIO

from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_EDGE_PX = 512
ALLOWED_FORMATS = {'JPEG', 'PNG', 'WEBP'}


class ImageRejected(ValueError):
    pass


def process_profile_photo(uploaded) -> ContentFile:
    if uploaded.size > MAX_UPLOAD_BYTES:
        raise ImageRejected('Photo must be 5 MB or smaller.')

    try:
        probe = Image.open(uploaded)
        probe.verify()
        uploaded.seek(0)
        image = Image.open(uploaded)
        image.load()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError):
        raise ImageRejected('That file is not a readable image.')

    if image.format not in ALLOWED_FORMATS:
        raise ImageRejected('Use a JPEG, PNG or WebP photo.')

    image = ImageOps.exif_transpose(image)
    if image.mode in ('RGBA', 'LA') or 'transparency' in image.info:
        rgba = image.convert('RGBA')
        flattened = Image.new('RGB', rgba.size, (255, 255, 255))
        flattened.paste(rgba, mask=rgba.split()[-1])
        image = flattened
    else:
        image = image.convert('RGB')
    image.thumbnail((MAX_EDGE_PX, MAX_EDGE_PX))

    buffer = BytesIO()
    image.save(buffer, format='JPEG', quality=85, optimize=True)
    return ContentFile(buffer.getvalue())
