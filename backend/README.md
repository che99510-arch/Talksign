# TokSign Django API

Django REST API implementation for TokSign. It uses SQLite for local development and implements email/password authentication, profile storage, text-to-sign matching, feedback persistence, and a health check.

## Setup

From this directory, create and activate a virtual environment, then install dependencies:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Set a private `DJANGO_SECRET_KEY` in `.env` before deployment. In local development, the default key is intentionally development-only.

## Run locally

```powershell
python manage.py migrate
python manage.py runserver 0.0.0.0:8000
```

The health endpoint is `http://localhost:8000/health`. For a Flutter or Expo Go client on a physical phone, run Django bound to `0.0.0.0` and configure the API base URL to the computer's **current Wi-Fi IPv4 address** (`http://<computer-LAN-IP>:8000`); ensure both devices are on the same network. Windows may assign a different LAN IP after a Wi-Fi reconnect. Android emulators can use `http://10.0.2.2:8000`.

Email/password registration requires at least 8 characters and rejects common, all-numeric, or email-similar passwords. If a password is rejected, the API returns the specific validation reason and the Expo client displays it. Registration accepts `fullName` and `phoneNumber`; the phone is normalized and saved with the account. Phone numbers must be unique. Login and registration have scoped request throttles.

The development server prints HTTP request lines and auth events to the terminal running `manage.py runserver`. Auth logs report whether registration or login was received, rejected, or succeeded; passwords and tokens are never logged.

## Media

Profile photos are saved under `backend/media/` (ignored by git) and served at `/media/` while `DJANGO_DEBUG` is true. Image handling uses Pillow, which `requirements.txt` installs.

## Tests

```powershell
python manage.py test api
```

## Endpoints

- `GET /health`

Password auth and communication profile (used by the Expo app):

- `POST /api/auth/register/` — `{ "email", "password", "full_name", "phone_number" }`; returns `201` with `{ user, access, refresh }`
- `POST /api/auth/login/` — `{ "identifier", "password" }` where `identifier` is an email or phone number; returns `{ user, access, refresh }`
- `POST /api/auth/token/refresh/` — `{ "refresh" }`; rotates the refresh token and returns a new pair
- `POST /api/auth/token/blacklist/` — `{ "refresh" }`; revokes a refresh token on sign-out
- `GET /api/auth/me/` and `PATCH /api/auth/me/` — current user, including `comm_mode`, `preferred_language`, `sign_system`, `accessibility_settings`, and `onboarding_completed`, `display_name`, `username` (stored lowercase; `@` is stripped; 3–30 letters, numbers or underscores; unique), `profile_picture_url`, and `tour_status` (`pending`, `completed` or `skipped`)
- `GET /api/auth/username/check/?username=` — `{ username, available, reason }`; requires a Bearer token
- `POST /api/auth/me/picture/` — multipart field `photo` (JPEG, PNG or WebP, 5 MB max); re-encoded to a 512 px JPEG and stored under `media/profile_pictures/`
- `DELETE /api/auth/me/picture/` — removes the profile photo and its file

Access tokens last 60 minutes and refresh tokens last 30 days with rotation and blacklisting.

Legacy and prototype routes (still active):

- `POST /v1/auth/otp/request` and `POST /v1/auth/otp/verify` — phone code sign-in; the code is printed to the server console
- `POST /v1/auth/profile/setup` — name and photo for new OTP users
- `GET /v1/auth/me`, `POST /v1/auth/login`, `POST /v1/auth/register` — earlier email/password routes
- `POST /v1/translate/text-to-sign` — authenticated; `{ "text": "..." }`
- `POST /v1/feedback` — authenticated; persists the recognition feedback

Authenticated endpoints use `Authorization: Bearer <accessToken>`.

The previous Node API remains in the repository root as a separate prototype. The Expo preview currently uses local demo data for chats, calls, and learning, but account registration and sign-in use this Django API.
