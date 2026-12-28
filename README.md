# BridgeTalk

BridgeTalk is an inclusive communication app for Deaf, non-speaking (AAC), and hearing users. The repository holds the Django API in `backend/` and the Expo (React Native) app in `mobile/`.

- `backend/`: Django 5.2 REST API with JWT auth, Channels WebSockets, and Expo push. See [backend/README.md](./backend/README.md).
- `mobile/`: Expo SDK 58 client (iOS, Android, and web preview). See [mobile/README.md](./mobile/README.md).
- `archive/`: the retired Flutter app and Express prototype, kept for reference only.
- `docs/`: Play Store and privacy policy drafts.

## Run the backend

Use Python 3.12 or later. From the project root:

```powershell
py -3.12 -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
python backend\manage.py migrate
python backend\manage.py runserver 0.0.0.0:8000
```

The health check is `http://localhost:8000/health`.

## Run the mobile app

```bash
cd mobile
npm install
cp .env.example .env   # set EXPO_PUBLIC_API_URL to the backend address
npm start
```

## Checks

```bash
cd backend && python manage.py test
cd mobile && npm run typecheck && npm test
```

## Secrets and generated files

`.env`, Python environments, database files, dependencies, and build output are ignored. Commit `.env.example`, never `.env` or a real secret.
