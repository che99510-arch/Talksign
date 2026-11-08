# Play Store submission checklist — TokSign

Status of this repository against Google Play policies. Items marked ✅ are
implemented in code; items marked 👤 must be done in Play Console (by a
human) or require assets we cannot generate here.

## Already handled in this repo ✅

| Requirement | What's in the repo |
|---|---|
| Unique package name | `com.toksign.app` (cannot change after first upload) |
| Release signing | `android/app/upload-keystore.jks` + `key.properties` (gitignored). **Back these up — losing the key means Play Key-rotation paperwork.** |
| Target API level | `flutter.targetSdkVersion` (Flutter 3.41 / SDK 36 — meets the current target-SDK bar) |
| Min SDK | 26 (Android 8.0 — comfortably above Play's minimum) |
| App label | `TokSign` (proper display name in launcher) |
| INTERNET permission | declared in the release manifest (also `VIEW https` queries for `url_launcher`) |
| App icon | TokSign adaptive icon (vector: purple gradient + speech-bubble hand), includes `monochrome` layer for Android 13+ themed icons |
| Privacy policy text | `docs/PRIVACY_POLICY.md` |
| Account deletion (policy 4.1 hard requirement) | Settings → Delete account |
| Consent for optional data | Onboarding consent screen + Settings consent management; landmark upload gated on recorded consent, off by default |
| AI transparency | In-app Responsible-AI notice (no medical/legal/emergency reliance) |
| Misleading-claim policy | Confidence tiers (High/Medium/Low/Unknown) — uncertain results are never shown as translations |
| Accessibility | Text scaling, high contrast, reduced motion, flash-call alerts |
| Data safety honesty | App works fully offline/demo; no analytics, no ads, no tracking SDKs |
| Versioning | `version: 1.0.0+1` in pubspec → versionName/versionCode |

## You must do in Play Console 👤

1. **Create the app** → App name `TokSign`, category **Communication**
   (or Lifestyle), tags: sign language, accessibility.
2. **Host the privacy policy** (docs/PRIVACY_POLICY.md) at a public URL and
   paste it into *App content → Privacy policy*. Add a link inside the app
   (Settings) once hosted.
3. **Data safety form** — declare:
   - Personal info: email **or** phone (sign-in), collected, encrypted in
     transit, deletable on request, optional.
   - Messages: collected for app functionality (chat/calls), encrypted in
     transit, deletable.
   - App activity: user feedback (correct/wrong recognitions).
   - Optional: sign video/landmarks — only with explicit consent, can be
     deleted by withdrawing consent.
   - **Not** collected: location, contacts, device identifiers, photos (as
     analytics), and nothing is sold.
4. **Content rating questionnaire (IARC)** — no violence, no sexual content,
   no gambling, no ads → typically "Everyone". Declare the AI feature.
5. **Target audience:** 13+ (accounts + AI input). Do not declare "designed
   for families".
6. **Ads declaration:** No ads, no in-app purchases → declare none.
7. **App access section:** the demo accepts **any email/password** (and any
   6-digit OTP) — tell reviewers that so they can get past the sign-in wall.
8. **Store listing assets:**
   - Hi-res icon 512×512 (export from the adaptive icon)
   - Feature graphic 1024×500
   - 2–16 phone screenshots (portrait) — chat, video call + interpreter
     panel, sign camera, text-to-sign, learn module
   - Short description (≤80 chars), full description (≤4000 chars)
9. **Play App Signing:** when uploading the first AAB, enrol in Play App
   Signing (Google re-signs with the play key; your upload key only
   authenticates uploads).
10. **Release track order (new personal accounts):** Closed testing with
    **≥12 testers for 14 continuous days** is mandatory before production
    access for accounts created after 13 Nov 2023 → then Production.
    Organisation/developer accounts with good standing may skip to
    Production; check your account type.
11. **Promotional video (optional)** and localized listing if you want
    broader reach.

## Build & upload

```bash
flutter build appbundle --release
# → build/app/outputs/bundle/release/app-release.aab  (~41 MB, signed)
```

**On this machine** the Android SDK lives under a path containing a space
(`C\:\\Users\\Anyame Shammah\\…`), which breaks the SDK's `apkanalyzer`
batch script during Flutter's post-build strip verification. Build through
the space-free 8.3 alias instead:

```bash
export ANDROID_SDK_ROOT='C:\\Users\\ANYAME~1\\AppData\\Local\\Android\\Sdk'
flutter build appbundle --release
```

(Moving the SDK to a space-free path permanently also fixes it — see
`flutter doctor`.) The SDK NDK is pinned to the installed r27b in
`build.gradle.kts` to avoid a multi-GB download on every fresh setup.

Upload `app-release.aab` to **Internal testing** first, smoke-test the
install, then promote through Closed testing → Production.

## Before you sign the forms

- Replace the placeholder contact email in `docs/PRIVACY_POLICY.md`.
- Take screenshots from a real device/emulator (`flutter run`, capture the
  six screens listed above).
- Confirm `version:` in pubspec.yaml increments (versionCode) on every
  upload.
