from django import forms
from django.contrib import admin
from django.core.files.uploadedfile import UploadedFile

from accounts.models import User
from common.uploads import SIGN_VIDEO_TYPES, UploadRejected, validate_media_upload

from .dictionary import SIGN_CLIP_MAX_BYTES, find_term_clashes, normalize_terms
from .models import ClipReview, SignClip, SignFeedback


class SignClipAdminForm(forms.ModelForm):
    class Meta:
        model = SignClip
        fields = ('gloss', 'terms', 'video', 'duration_ms')

    def clean_gloss(self):
        return self.cleaned_data['gloss'].strip().upper()

    def clean_terms(self):
        terms = self.cleaned_data.get('terms') or []
        if not isinstance(terms, list) or not all(isinstance(t, str) for t in terms):
            raise forms.ValidationError('Enter a JSON list of strings, for example ["thank you", "thanks"].')
        keys = normalize_terms(terms)
        if not keys:
            raise forms.ValidationError('Add at least one English word or phrase.')

        clashes = find_term_clashes(keys, exclude_pk=self.instance.pk)
        if clashes:
            gloss, overlap = clashes[0]
            raise forms.ValidationError(f'{", ".join(overlap)} already maps to {gloss}.')
        return keys

    def clean_video(self):
        video = self.cleaned_data.get('video')
        if isinstance(video, UploadedFile):
            try:
                self.instance.mime_type = validate_media_upload(video, SIGN_VIDEO_TYPES, SIGN_CLIP_MAX_BYTES)
            except UploadRejected as exc:
                raise forms.ValidationError(str(exc))
        return video


class ClipReviewInline(admin.TabularInline):
    model = ClipReview
    extra = 0
    fields = ('reviewer', 'decision', 'note', 'updated_at')
    readonly_fields = ('updated_at',)

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        if db_field.name == 'reviewer':
            kwargs['queryset'] = User.objects.filter(profile__deaf_reviewer=True)
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


@admin.register(SignClip)
class SignClipAdmin(admin.ModelAdmin):
    form = SignClipAdminForm
    inlines = (ClipReviewInline,)
    list_display = ('gloss', 'verified', 'validated_by', 'duration_ms', 'created_at')
    list_filter = ('verified',)
    search_fields = ('gloss',)
    readonly_fields = ('verified', 'validated_by')

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)
        form.instance.apply_reviews()


@admin.register(SignFeedback)
class SignFeedbackAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'kind', 'predicted_text', 'reference_text', 'model_version', 'created_at')
    list_filter = ('kind', 'include_landmarks', 'consent_to_contribute')
    readonly_fields = ('user',)
