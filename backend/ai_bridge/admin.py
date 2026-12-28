from django import forms
from django.contrib import admin
from django.core.files.uploadedfile import UploadedFile

from common.uploads import SIGN_VIDEO_TYPES, UploadRejected, validate_media_upload

from .dictionary import SIGN_CLIP_MAX_BYTES, find_term_clashes, normalize_terms
from .models import SignClip, SignFeedback


class SignClipAdminForm(forms.ModelForm):
    class Meta:
        model = SignClip
        fields = ('gloss', 'terms', 'video', 'duration_ms', 'verified', 'validated_by')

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

    def clean(self):
        cleaned = super().clean()
        if cleaned.get('verified') and not (cleaned.get('validated_by') or '').strip():
            self.add_error('validated_by', 'A verified clip needs the name of the person who validated it.')
        return cleaned

    def clean_video(self):
        video = self.cleaned_data.get('video')
        if isinstance(video, UploadedFile):
            try:
                self.instance.mime_type = validate_media_upload(video, SIGN_VIDEO_TYPES, SIGN_CLIP_MAX_BYTES)
            except UploadRejected as exc:
                raise forms.ValidationError(str(exc))
        return video


@admin.register(SignClip)
class SignClipAdmin(admin.ModelAdmin):
    form = SignClipAdminForm
    list_display = ('gloss', 'verified', 'duration_ms', 'created_at')
    list_filter = ('verified',)
    search_fields = ('gloss',)


@admin.register(SignFeedback)
class SignFeedbackAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'kind', 'predicted_text', 'reference_text', 'model_version', 'created_at')
    list_filter = ('kind', 'include_landmarks', 'consent_to_contribute')
    readonly_fields = ('user',)
