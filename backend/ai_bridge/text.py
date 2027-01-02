import re

TOKEN_PATTERN = re.compile(r"[a-z0-9']+")


def tokenize(text):
    return TOKEN_PATTERN.findall(text.replace('’', "'").lower())


def term_key(term):
    return ' '.join(tokenize(term))
