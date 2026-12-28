# BridgeTalk Django API

Django REST API for BridgeTalk. It covers accounts, chat, calls, the AI bridge boundary, WebSocket realtime events, and Expo push. LiveKit tokens and speech services arrive in later phases.

## Setup

From this directory, create and activate a virtual environment, then install dependencies:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Set a private `DJANGO_SECRET_KEY` in `.env` before deployment. The development default is intentionally insecure.

If you have a `db.sqlite3` from before Phase 1, delete it. The user model changed to `accounts.User` (email login), so the old database is incompatible.

## Run locally

```powershell
python manage.py migrate
daphne -b 0.0.0.0 -p 8000 config.asgi:application
```

`python manage.py runserver` also serves WebSockets while `daphne` is installed, but `daphne` is the closer match to production.

Health check: `GET http://localhost:8000/health`.

Push notifications are off by default. Set `EXPO_PUSH_ENABLED=true` in `.env` to send them through Expo's push service; the device must have registered an Expo push token.

## Media

- Profile photos: `backend/media/` (public, served at `/media/` while `DJANGO_DEBUG` is true). Re-encoded to a 512 px JPEG.
- Chat media and sign clips: `backend/private_media/` (never served directly). Clients download them through authenticated endpoints.
- Uploads are checked by file signature (magic bytes), not by filename or the browser's content type.

| Upload | Types | Limit |
| --- | --- | --- |
| Profile photo | JPEG, PNG, WebP | 5 MB |
| Sign video message | MP4, WebM | 25 MB, 60 s |
| Voice note | M4A/MP4, MP3, WAV, OGG, WebM | 10 MB, 5 min |
| Sign clip (admin) | MP4, WebM | 25 MB |

Durations are supplied by the client and trusted within these limits.

## Tests

```powershell
python manage.py test
```

## Endpoints

All endpoints except register, login, token refresh, and health require `Authorization: Bearer <access>`. Request and response fields use snake_case.

### Accounts (`/api/auth/`)

- `POST register/`: `{ email, password, full_name, phone_number? }`. Returns `201` with `{ user, access, refresh }`. Duplicate email returns `400`.
- `POST login/`: `{ email, password }`. Returns `{ user, access, refresh }`. Sign-in is by email only.
- `POST token/refresh/`: `{ refresh }`. Rotates the refresh token; the old one is blacklisted.
- `POST token/blacklist/`: `{ refresh }`. Revokes a refresh token on sign-out.
- `GET` and `PATCH me/`: profile. Writable fields: `full_name`, `display_name`, `username`, `discoverable`, `comm_mode`, `preferred_language`, `sign_system`, `accessibility_settings` (merged), `onboarding_completed`, `tour_status`. `phone_number` is read-only.
- `POST me/picture/` (multipart `photo`) and `DELETE me/picture/`.
- `GET username/check/?username=`.
- `GET contacts/search/?q=`: exact match only, and only for users with `discoverable: true`. `q` may be `@username`, an exact email, or a `+` phone number.
- `POST account/delete/`: `{ password }`. Deletes the account, its profile photo, its messages, and their media files.
- `POST push-tokens/`: `{ token, platform: "ios" | "android" }`. Registers an Expo push token (`ExponentPushToken[...]`) for the signed-in user. A token registered by another user moves to the new user.
- `DELETE push-tokens/`: `{ token }`. Removes the caller's own token, for sign-out.

### Chat (`/api/chat/`)

- `GET conversations/`: conversations with `unread_count`, `last_message`, and `participants`.
- `POST conversations/`: `{ kind: "direct", user_id }` (returns the existing conversation if there is one), or `{ kind: "group", title, user_ids: [2 to 20] }`. Every added user must be discoverable.
- `GET conversations/<id>/messages/?limit=30&before=<id>`: newest first. Use `next_before` for the next page.
- `POST conversations/<id>/messages/`: JSON for `text` and `aac_speech` (`body`). Multipart for `sign_video` and `voice_note` (`file`, `duration_ms`, optional `body` caption up to 500 characters).
- `POST conversations/<id>/read/`: marks the conversation read.
- `DELETE messages/<id>/`: sender only. Deletes the message and its file.
- `GET messages/<id>/media/`: participants only.

### Realtime (WebSocket)

Open `ws://<host>/ws/inbox/` or `ws://<host>/ws/chat/<conversation_id>/`, then send `{ "type": "auth", "token": "<access>" }` as the first frame. The server replies `{ "type": "session.ready" }`. Frames are JSON in the form `{ "type": "...", "data": { ... } }`.

Close codes: `4401` for a missing or invalid token, `4403` when a chat socket is requested by a non-participant.

- **Inbox** (`/ws/inbox/`, per user): `conversation.updated` `{ conversation_id }` when a conversation changes (new message, deletion, read, creation). Refetch the list from `GET conversations/`. `call.updated` with the call payload (`direction` is relative to the recipient) on every call state change.
- **Room** (`/ws/chat/<id>/`, participants only):
  - `message.created`: the message without `media_url`. Media is fetched from `GET messages/<id>/media/`. Carries `mine`.
  - `message.deleted`: `{ id, conversation_id }`.
  - `read.updated`: `{ user_id, last_read_id }`. Clients take the larger of their local value and `last_read_id`.
  - `typing` and `signing`: send `{ "type": "typing" | "signing", "active": true | false }`. The server relays `{ user_id, active }` to the other participants and does not store it.

Realtime events reach other processes only through Redis (`REDIS_URL`). Without it, run one daphne process and do not run the sweeper.

### Push

Push payloads carry only a generic title and body (`BridgeTalk`, `New message` or `Incoming call`) and an identifier in `data` (`{type: "message", conversation_id}` or `{type: "call", call_id}`). Message text and media never leave the server in a push. Tokens that Expo reports as `DeviceNotRegistered` are removed.

### Calls (`/api/calls/`)

One-to-one calls only.

- `GET ?status=&direction=incoming|outgoing`: the caller's calls.
- `POST` `{ callee_id }`: starts a call. The callee must be discoverable. Returns `409` if either user is already on a call.
- `GET <id>/`.
- `POST <id>/answer/` (callee), `POST <id>/decline/` (callee), `POST <id>/end/` (caller cancels while ringing; either party ends an active call).

Ringing calls expire after `CALL_RING_TIMEOUT_SECONDS` (default 45) and become `missed`. Run the sweeper next to the API server so this happens without a request:

```powershell
python manage.py expire_calls --interval 5
```

The sweeper refuses to start unless `REDIS_URL` is set, because its updates reach the API process through Redis.

### AI bridge (`/api/ai/`)

- `POST text-to-sign/`: `{ text }` (up to 500 characters). Greedy longest-phrase match against **verified** clips only. Returns `{ clips: [{term, gloss, clip_id, duration_ms, url}], unknown: [...] }`.
- `GET clips/<id>/media/`: a verified clip, authenticated.
- `POST feedback/`: `{ reference_text, predicted_text, kind: "was_wrong" | "was_right", model_version, include_landmarks?, consent_to_contribute? }`. `include_landmarks: true` requires `consent_to_contribute: true`.

Sign clips are added in the Django admin (`/admin/`). A clip is served only after it is marked verified. No clips are seeded, so text-to-sign returns everything as `unknown` until the verified dictionary is loaded.

Access tokens last 60 minutes. Refresh tokens last 30 days, rotate on use, and are blacklisted after rotation.

## Not in Phase 1

- LiveKit tokens, speech-to-text, text-to-speech, and the sign recognizer boundary: Phase 5b.
- SMS OTP and Google sign-in: V1.1.
- S3/R2 storage: the private storage backend is a single class (`common/storage.py`), so production storage replaces it there.
