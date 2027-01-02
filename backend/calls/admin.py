from django.contrib import admin, messages

from .interpreter import publish_interpreter
from .models import CallActionRejected, CallLog, InterpreterRequest


@admin.register(CallLog)
class CallLogAdmin(admin.ModelAdmin):
    list_display = ('id', 'caller', 'callee', 'status', 'created_at', 'duration_seconds')
    list_filter = ('status',)


@admin.register(InterpreterRequest)
class InterpreterRequestAdmin(admin.ModelAdmin):
    list_display = ('id', 'call', 'requested_by', 'status', 'created_at', 'connected_at', 'closed_at')
    list_filter = ('status',)
    readonly_fields = ('call', 'requested_by', 'created_at', 'responded_at', 'connected_at', 'closed_at')
    actions = ('mark_connected', 'mark_closed')

    def has_add_permission(self, request):
        return False

    @admin.action(description='Mark selected queued requests as interpreter connected')
    def mark_connected(self, request, queryset):
        connected = 0
        for interpreter_request in queryset.select_related('call'):
            try:
                interpreter_request.mark_connected()
            except CallActionRejected:
                continue
            publish_interpreter(interpreter_request)
            connected += 1
        self.message_user(request, f'{connected} request(s) marked connected.', messages.SUCCESS)

    @admin.action(description='Close selected interpreter requests')
    def mark_closed(self, request, queryset):
        closed = 0
        for interpreter_request in queryset.select_related('call').filter(status__in=InterpreterRequest.OPEN):
            interpreter_request.settle()
            publish_interpreter(interpreter_request)
            closed += 1
        self.message_user(request, f'{closed} request(s) closed.', messages.SUCCESS)
