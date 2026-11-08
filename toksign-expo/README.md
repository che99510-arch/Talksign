# TokSign Expo preview

This is a React Native / Expo Go version of TokSign for quickly exploring the mobile experience. It carries over the lavender, soft-card design and includes local demos for conversations, BSL learning, phrase playback, call/interpreter controls, sign-to-text, and accessibility settings.

## Run on a phone

1. Install **Expo Go** on the phone.
2. From this directory, run `npm install`.
3. Run `npx expo start --tunnel` and scan the QR code shown by Expo Go.

The checked-in preview QR image is generated from the active tunnel URL. If Expo gives you a new URL after restarting, regenerate it with `node scripts/make-expo-qr.cjs <exp://URL>`.

The app uses demo data held in memory. Calls, captions, and sign recognition are interactive previews; they do not connect to a backend, use the camera, or send messages over a network.
