from django.contrib import admin

from .models import FeedbackReport, UserProfile


@admin.register(FeedbackReport)
class FeedbackReportAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'kind', 'model_version', 'created_at')
    list_filter = ('kind', 'include_landmarks')
    search_fields = ('user__email', 'reference_text', 'predicted_text')


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'full_name', 'phone_number')
    search_fields = ('user__email', 'full_name', 'phone_number')
