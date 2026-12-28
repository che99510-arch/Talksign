# BridgeTalk mobile

Expo SDK 58 client for BridgeTalk. Phase 3 covers the theme, the JWT and refresh client, the auth and onboarding gate, and the Welcome, Register, and Communication Profile screens, plus the three-tab shell (Chats, Calls, Profile). Chats and Calls are placeholders until later phases.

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

`npm test` runs the Node test runner over `test/*.test.ts` (API client refresh and error handling, session status).

## Layout

- `App.tsx`: providers and root.
- `src/Root.tsx`: auth gate (loading, signed out, onboarding, signed in).
- `src/api/`: API base URL, `createApiClient` (bearer auth, single-flight refresh on 401, session clear on refresh rejection), account endpoints, token storage.
- `src/session/`: session provider and status mapping.
- `src/screens/`: Welcome, Register (step 1 of 2), Login, Communication Profile (step 2 of 2).
- `src/shell/MainTabs.tsx`: Chats, Calls, and Profile tabs.
- `src/theme.ts`: colour, spacing, and type tokens (primary `#6C47FF`, secondary `#2563EB`).

## Token storage

Native builds store tokens in `expo-secure-store`. The web preview uses `sessionStorage` because SecureStore has no web implementation. Web is not a V1 target.
