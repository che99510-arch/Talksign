# Play Store submission checklist — BridgeSign

Status of this repository against Google Play policies, checked against the code
on 28 December 2026. Three groups:

- **Done** — implemented and checked in code.
- **Gap** — must be fixed in code or infrastructure before submission.
- **Play Console** — a human must do this in Play Console.

## Done in this repository

| Requirement | Where |
|---|---|
| App name `BridgeSign` | `mobile/app.json` (`expo.name`) |
| Package name `com.group7.bridgesign` | `mobile/app.json` (`expo.android.package`). Cannot change after the first upload. Availability is confirmed only when you create the app in Play Console. |
| Account deletion in the app | Settings → Delete account. Requires the password. Removes the account, profile photo, push tokens, sent messages and their files, call records, and sign feedback. |
| No ads, analytics, or crash-reporting SDKs | `mobile/package.json` has none. |
| Secure sign-in storage | Session stored with `expo-secure-store` (native). |
| Notification permission asked after sign-in | `mobile/src/session/SessionProvider.tsx`, `mobile/src/notifications/push.ts`. |
| Contact search does not read the device address book | Search is by exact email, username, or phone typed in. |
| Discoverable off by default | `backend/accounts/models.py`. |
| Private file storage for message media and sign clips | `backend/common/storage.py`, `PrivateFileSystemStorage`. |
| Minimum Android version | Set by Expo SDK 58 defaults. Confirm in the built manifest. |
| In-app AI notice | Sign library drawer and live captions panel (`mobile/src/components/AiNotice.tsx`). |
| Notification tap opens the chat or the calls tab | `mobile/src/notifications/target.ts`, `mobile/src/shell/MainTabs.tsx`. No banner while the app is open. |
| EAS build profiles | `mobile/eas.json`: development and production (app bundle, auto-increment). |
| Privacy policy page | `GET /privacy/` on the API host, rendered from `docs/PRIVACY_POLICY.md`. Linked from Settings → Privacy policy. |
| Web account deletion | `/delete-account/` on the API host. Email and password, same deletion as in the app, rate limited. |

## Gaps to fix before submission

1. **Account deletion web link.** The page exists at `<API host>/delete-account/`.
   After the backend is deployed, paste that URL into Play Console's data deletion
   section. The page needs the production API host, so it is not reachable until
   then.
2. **Done:** the in-app AI notice (see the table above).
3. **Done:** the EAS build profiles (see the table above).
4. **No EAS project ID.** `extra.eas.projectId` is missing, so push tokens never
   register. Run `eas init` from `mobile/`. Then add FCM credentials with
   `eas credentials` so Android push works.
5. **Production file storage needs credentials.** Media (profile photos, message
   attachments, sign clips) goes to Cloudflare R2 when `MEDIA_STORAGE=s3` is set,
   as `render.yaml` does. Still needed: create the R2 bucket, set the access keys,
   `AWS_STORAGE_BUCKET_NAME`, and `AWS_S3_ENDPOINT_URL` in Render, deploy, and
   confirm a profile photo loads from a signed URL.
6. **Done:** the delete-message control. Long press your own message in a chat
   and confirm.
7. **Data export by request.** The privacy policy says export is by request. Confirm
   the requester's identity, then run
   `python manage.py export_user_data <email> --output <new-file>.json` from
   `backend/`, which never overwrites a file. Users can also download a copy in
   Settings > Account, which asks for their password (`POST /api/auth/account/export/`,
   rate limited to 5 an hour). The copy is saved as a JSON file and shared through
   the device share sheet. Both include the account, profile,
   conversations, the user's own messages, call records, and sign feedback, and
   exclude other people's messages, push token values, and media files.
8. **Feedback and consent.** The Sign library has "was right" and "was wrong"
   buttons that save feedback through the sign-feedback API. The feedback includes
   the typed phrase, so declare it in the Data safety form below. The first time
   a user sends feedback, a consent prompt asks whether to share it to improve sign
   translations (default off, changeable in Settings > Privacy). The server sends
   contributions only when both the profile and the feedback agree, and withdrawing
   consent stops existing contributions. `include_landmarks` stays false.
9. **Launcher icon and in-app logo.** Done: the launcher icon, adaptive icon,
   monochrome icon, favicon, and the in-app wordmark (`bridgesign-logo.png`) use
   the approved mark. Check them on a device before submission.
10. **Merged Android permissions.** Expo plugins add the camera, microphone,
    notification, and internet permissions. After the first EAS build, check the
    merged manifest matches the Data safety declarations.
11. **Production backend.** Play review needs a reachable backend. `render.yaml` at
    the repo root defines the API (Daphne), the caption worker, the call sweeper,
    Postgres, and Redis. Still needed: connect the repo as a Render Blueprint, set
    the values marked `sync: false`, point LiveKit at a production project rather
    than the staging one in `backend/.env`, then check HTTPS/WSS, `/health`, and that
    both workers stay running.

## Play Console — you must do this

1. **Create the app.** Name `BridgeSign`, package `com.group7.bridgesign`,
   category **Communication**, free.
2. **Privacy policy URL.** The policy is served at `<API host>/privacy/`. Fill in
   every `[...]` placeholder in `docs/PRIVACY_POLICY.md`, deploy the backend over
   HTTPS, and paste `https://<API host>/privacy/` into **App content → Privacy
   policy**.
3. **Data safety form.** Declare:
   - **Personal info:** name, email address (required), phone number (optional),
     user ID. Collected. Encrypted in transit. Deletable in the app.
   - **Photos:** profile photo (optional). Collected. Deletable.
   - **Photos and videos:** sign clips you send in a conversation. Collected,
     stored on the server, and shared with the conversation. Deletable only by
     deleting the message or your account.
   - **Messages:** text messages and voice notes. Collected. Shared with the other
     people in the conversation. Deletable by deleting the message or your
     account.
   - **Sign feedback:** the phrase you typed and the sign output shown in the Sign
     library when you tap "was right" or "was wrong". Collected, linked to your
     account, not shared with other users. Deletable by deleting your account.
   - **Interpreter requests:** who asked for a sign language interpreter on a
     1:1 call, whether the other person agreed, and the times. Collected, kept with
     the call record, and deleted with your account.
   - **Audio:** voice notes you send are collected and stored like messages. Call
     audio and captions are processed for calls and captions and not stored after
     the call. BridgeSign does not record calls. Verify the form's retention
     wording against this.
   - **Device or other IDs:** notification push token. Collected for
     notifications.
   - **App activity and app info:** none. No analytics.
   - **Location, contacts, health, financial info:** not collected.
   - **Sharing:** with service providers only. Render (hosting and database),
     Cloudflare R2 (media storage), LiveKit Cloud (call media), and the Expo push
     service, which delivers through Google and Apple. Interpreters are arranged by
     BridgeSign staff, and no outside interpreter company receives a call.
   - Do not declare sign recognition or landmark collection (see gap 8).
4. **Content rating (IARC).** Answer yes to user-to-user communication (chat
   and calls). Answer no to violence, sexual content, gambling, and ads. Declare
   the AI features.
5. **Target audience.** 13 and over. Do not declare the app for children or
   families.
6. **Ads.** Declare no ads. No in-app purchases.
7. **App access.** There is no demo mode. Create a test account on the deployed
   backend and give its email and password to reviewers. Give a second account
   so reviewers can test chat and calls. Do not include any server keys.
8. **Store listing.**
   - 512×512 high-resolution icon.
   - 1024×500 feature graphic.
   - 2–8 phone screenshots from a real device: chat, a call with captions, the
     sign library, and settings.
   - Short description (80 characters or fewer) and full description (4000
     characters or fewer). Describe the AI limits honestly.
9. **Play App Signing.** Enrol on the first upload. Google re-signs the app.
   Your upload key only authenticates uploads.
10. **Testing tracks.** If this is a personal developer account created after
    13 November 2023, Play requires a closed test with at least 12 testers who stay
    opted in for 14 continuous days, then an application for production access
    (reviews usually take up to 7 days). Plan for about three weeks after testers
    join. Organization accounts and older personal accounts are exempt. Check
    Play Console's own requirements page for your account before you plan around it.

## Build and upload

After gap 4 (`eas init`) is done:

```bash
cd mobile
eas build --platform android --profile production
```

This produces an AAB. Upload it to **Internal testing**, install it on a device,
and test sign-in, chat, a call with captions, notifications, and account deletion.
Then promote it to **Closed testing**, and then **Production**.

A JavaScript bundle export has succeeded locally. No store build has been made
yet.

## Before you sign the forms

- Fill in every placeholder in `docs/PRIVACY_POLICY.md`.
- Confirm the Data safety answers match the policy.
- Take screenshots from a real device, not from a simulator.
- Increase the version on every upload.
