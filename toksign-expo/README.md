# TokSign Expo preview

This is a React Native / Expo Go version of TokSign for quickly exploring the mobile experience. It carries over the lavender, soft-card design and includes local demos for conversations, BSL learning, phrase playback, call/interpreter controls, sign-to-text, and accessibility settings.

## Run on a phone

1. Install **Expo Go** on the phone.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_BASE_URL` to your computer's LAN IP and Django port (for example `http://192.168.1.20:8000`).
3. From this directory, run `npm install`.
4. Start Django from `backend/` with `python manage.py runserver 0.0.0.0:8000`.
5. Run `npx expo start --tunnel` and scan the QR code shown by Expo Go.

The checked-in preview QR image is generated from the active tunnel URL. If Expo gives you a new URL after restarting, regenerate it with `node scripts/make-expo-qr.cjs <exp://URL>`.

Sign-up and sign-in use the Django API. Sign-up requires a name, phone number, email, and password; sign-in uses email and password. The JWT is stored in the device's secure storage and checked against the API on app launch.

Chats, calls, captions, sign recognition, and lessons still use demo data; they do not connect to a backend, use the camera, or send messages over a network.
