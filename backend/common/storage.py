import os

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from storages.backends.s3 import S3Storage


class PrivateFileSystemStorage(FileSystemStorage):
    @property
    def base_location(self):
        return str(settings.PRIVATE_MEDIA_ROOT)

    @property
    def location(self):
        return os.path.abspath(self.base_location)


def private_storage():
    if settings.MEDIA_STORAGE == 's3':
        return S3Storage()
    return PrivateFileSystemStorage()


def delete_stored_file(field_file):
    if field_file and field_file.name:
        field_file.storage.delete(field_file.name)
