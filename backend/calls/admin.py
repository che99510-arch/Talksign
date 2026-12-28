from django.contrib import admin

from .models import CallLog


@admin.register(CallLog)
class CallLogAdmin(admin.ModelAdmin):
    list_display = ('id', 'caller', 'callee', 'status', 'created_at', 'duration_seconds')
    list_filter = ('status',)
