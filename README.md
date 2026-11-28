# TokSign

TokSign is a Flutter app and Expo Go preview for BSL learning and communication. The Django API in `backend/` is the current backend implementation. The original Express prototype remains in the repository root as a reference.

## Run the Django backend

Use Python 3.12 or later. From the project root:

```powershell
py -3.12 -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
python backend\manage.py migrate
python backend\manage.py runserver 0.0.0.0:8000
```

The health check is `http://localhost:8000/health`. See [backend/README.md](./backend/README.md) for API details and deployment configuration.

The Expo Go app uses the Django backend for email/password sign-up and sign-in. Copy `toksign-expo\.env.example` to `toksign-expo\.env` and set `EXPO_PUBLIC_API_BASE_URL` to `http://<computer-LAN-IP>:8000`; both devices must be on the same Wi-Fi network. Android emulators use `http://10.0.2.2:8000`. The phone number is collected at registration; sign-in uses email and password.

Flutter email/password authentication also uses this API. Set its base URL when running:

```powershell
flutter run --dart-define=API_BASE_URL=http://localhost:8000
```

For Flutter on a physical phone, use the computer's LAN IP instead of `localhost`.

## Original Express prototype

The Node API is a legacy reference prototype with in-memory users; it is not used by the Expo app and does not provide persistent accounts. To run it separately from the project root, use Node.js 18 or later, copy `.env.example` to `.env`, set a private `JWT_SECRET`, then run:

```powershell
npm ci
npm start
```

It listens on port 3000. Do not run both APIs on the same port.

## Flutter checks

```powershell
flutter analyze
flutter test
```

## Secrets and generated files

`.env`, Python environments, database files, dependencies, and build output are ignored. Commit `.env.example`, never `.env` or a real secret.
