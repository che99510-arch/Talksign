# BridgeSign mobile

Expo SDK 58 client for BridgeSign (iOS, Android, and web preview). The app has three tabs (Chats, Calls, Profile) and covers account onboarding, one-to-one and group chat, voice and sign-video messages, polls, pins, reactions, disappearing messages, one-to-one and group calls with live captions, sign-language interpreter requests, sign clip playback, and the settings for accessibility, speech voice, and data export.

## Run

1. Start the backend (see the root README).
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`:
   - Simulator or browser on the same machine: `http://localhost:8000`
   - Android emulator: `http://10.0.2.2:8000`
   - Physical phone: `http://<computer-LAN-IP>:8000` (same Wi-Fi network)
3. `npm install`
4. `npm start`, then open in Expo Go, an emulator, or `npm run web`.

## Checks

```bash
npm run typecheck
npm test
```

`npm test` runs the Node test runner over `test/*.test.ts`. These are unit tests for the API clients, formatting, the accessibility and voice settings, capability tiers, interpreter status mapping, and the caption transport.

The `test/e2e/*.e2e.ts` files exercise the live API and are not part of `npm test`. Start the backend, then run them with `node --test --experimental-strip-types test/e2e/*.e2e.ts`. Set `E2E_BASE` to point them at another server (default `http://127.0.0.1:8000`).

## Layout

- `App.tsx`: providers and root.
- `src/Root.tsx`: auth gate (loading, signed out, onboarding, signed in).
- `src/api/`: API base URL, `createApiClient` (bearer auth, single-flight refresh on 401, session clear on refresh rejection), and endpoint modules for accounts, chat, calls, and AI capabilities. Token storage lives here too.
- `src/session/`: session provider and status mapping.
- `src/realtime/`: inbox event provider shared by chat and call screens.
- `src/chat/`: chat list and thread, groups, polls, pins, reactions, replies, disappearing messages, voice notes, and sign-video recording.
- `src/calls/`: call and group call screens, live media, captions, and the interpreter panel and sign interpreter screen.
- `src/speech/`: text-to-speech with device voices and caption formatting.
- `src/sign/`: fingerspelling letter classifier (landmark normalization and a small MLP forward pass over the bundled `assets/sign/letters.json`). Trained by `tools/sign_letters/`.
- `src/settings/`: settings, accessibility, voice picker, profile, data export, and legal text.
- `src/components/`: shared UI, avatars, AI notices, and the capability list with its tier labels.
- `src/screens/`: Welcome, Register, Login, Communication Profile, and offline screens.
- `src/shell/MainTabs.tsx`: the three tabs.
- `src/theme.ts`: colour, spacing, and type tokens (primary `#6C47FF`, secondary `#2563EB`).

## Token storage

Native builds store tokens in `expo-secure-store`. The web preview uses `sessionStorage` because SecureStore has no web implementation. Web is not a V1 target.

## Device-only behaviour

Some features cannot be verified in the Node test runner and need a device or emulator check: call audio and video, caption panels, the interpreter consent prompt, the voice picker playing through the device speech engine, and the Personal Voice behaviour. The letter classifier is tested against the training-time outputs, but the camera practice screen that feeds it is not built yet.
