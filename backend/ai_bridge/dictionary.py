from common.uploads import MB

from .models import SignClip
from .text import term_key

SIGN_CLIP_MAX_BYTES = 25 * MB


def normalize_terms(terms):
    keys = []
    for term in terms:
        key = term_key(term)
        if key and key not in keys:
            keys.append(key)
    return keys


def find_term_clashes(keys, exclude_pk=None):
    clashes = []
    for other in SignClip.objects.exclude(pk=exclude_pk).filter(verified=True):
        overlap = {term_key(t) for t in other.terms}.intersection(keys)
        if overlap:
            clashes.append((other.gloss, sorted(overlap)))
    return clashes
