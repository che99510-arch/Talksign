from accounts.push import notify_users
from common.realtime import publish_user


def interpreter_payload(request):
    return {
        'id': request.pk,
        'call_id': request.call_id,
        'status': request.status,
        'requested_by_id': request.requested_by_id,
        'created_at': request.created_at,
        'responded_at': request.responded_at,
        'connected_at': request.connected_at,
        'closed_at': request.closed_at,
    }


def publish_interpreter(request):
    payload = interpreter_payload(request)
    for user_id in (request.call.caller_id, request.call.callee_id):
        publish_user(user_id, 'interpreter.updated', payload)


def notify_interpreter_requested(request):
    other_id = request.call.callee_id if request.requested_by_id == request.call.caller_id else request.call.caller_id
    notify_users(
        [other_id],
        title='BridgeSign',
        body='An interpreter has been requested for your call. Open the call to agree or decline.',
        data={'type': 'call', 'call_id': request.call_id},
    )
