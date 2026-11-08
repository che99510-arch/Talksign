# TokSign

TokSign is a Flutter app for BSL learning and communication, with a small Express API used for local backend integration.

## Run the backend locally

Use Node.js 18 or later. Copy `.env.example` to `.env`, set a private `JWT_SECRET`, then install and run:

```powershell
npm ci
npm start
```

The API listens on `http://localhost:3000` by default. `GET /health` is the health check. The demo login is `demo@toksign.app` / `demo1234`; use it only for local development.

## Run the Flutter app against the API

```powershell
flutter pub get
flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:3000
```

For an Android emulator use `http://10.0.2.2:3000`. For a physical device use the computer's LAN address. Use HTTPS for a deployed API.

When `API_BASE_URL` is omitted, the app stays in demo mode. Email login and registration use the API when it is set. Chat, sign playback, sign recognition, and speech captions still use local/demo implementations; the API currently includes prototype auth, text-to-sign matching, feedback, and a placeholder STT WebSocket.

## Project checks

```powershell
flutter analyze
flutter test
```

## GitHub

The Git repository is this directory. `.env`, dependencies, and build output are ignored. Commit `.env.example`, never `.env` or a real JWT secret.
