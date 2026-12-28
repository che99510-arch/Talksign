import re

from django.http import HttpResponse, StreamingHttpResponse

RANGE_PATTERN = re.compile(r'^bytes=(\d*)-(\d*)$')
CHUNK_SIZE = 64 * 1024


def media_response(request, field_file, content_type):
    size = field_file.size
    header = request.META.get('HTTP_RANGE')
    if header is None:
        response = StreamingHttpResponse(_chunks(field_file, 0, size - 1), content_type=content_type)
        response['Content-Length'] = str(size)
    else:
        span = _requested_span(header.strip(), size)
        if span is None:
            response = HttpResponse(status=416)
            response['Content-Range'] = f'bytes */{size}'
            response['Accept-Ranges'] = 'bytes'
            return response
        start, end = span
        response = StreamingHttpResponse(_chunks(field_file, start, end), status=206, content_type=content_type)
        response['Content-Range'] = f'bytes {start}-{end}/{size}'
        response['Content-Length'] = str(end - start + 1)
    response['Accept-Ranges'] = 'bytes'
    return response


def _requested_span(header, size):
    match = RANGE_PATTERN.match(header)
    if not match or not (match.group(1) or match.group(2)) or size == 0:
        return None
    first, last = match.groups()
    if first:
        start = int(first)
        end = min(int(last), size - 1) if last else size - 1
    else:
        start = max(size - int(last), 0)
        end = size - 1
    if start > end or start >= size:
        return None
    return start, end


def _chunks(field_file, start, end):
    with field_file.open('rb') as handle:
        handle.seek(start)
        remaining = end - start + 1
        while remaining > 0:
            data = handle.read(min(CHUNK_SIZE, remaining))
            if not data:
                break
            remaining -= len(data)
            yield data
