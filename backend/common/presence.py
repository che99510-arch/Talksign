from django.core.cache import cache

PRESENCE_TTL_SECONDS = 6 * 60 * 60


def _key(user_id):
    return f'presence:{user_id}'


def is_online(user_id):
    return bool(cache.get(_key(user_id)))


def open_connection(user_id):
    key = _key(user_id)
    cache.add(key, 0, PRESENCE_TTL_SECONDS)
    return cache.incr(key) == 1


def close_connection(user_id):
    key = _key(user_id)
    try:
        remaining = cache.decr(key)
    except ValueError:
        return False
    if remaining > 0:
        return False
    cache.delete(key)
    return True
