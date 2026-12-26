# Srot Chain

Farm-to-factory traceability for every handoff.

## Run the frontend

From `frontend/`, start Vite with `npm run dev -- --host` to make the development server available on the local network.

Camera-based QR scanning requires a secure browser context. `http://localhost` works on the development computer, but a phone opening the Vite LAN address (for example, `http://192.168.x.x:5173`) does not get the localhost exception. For phone testing, expose the dev server through a trusted HTTPS tunnel (for example, `ngrok http 5173`) or configure Vite with a locally trusted HTTPS certificate (for example, one generated with `mkcert`), then open that HTTPS URL on the phone and allow camera access. If camera access is unavailable or denied, use the scanner's manual batch ID field.

## Run the backend

The backend scaffold is in `backend/`. Copy `backend/.env.example` to `backend/.env`, set a private `SROT_JWT_SECRET`, then run `npm run dev:backend` from the repository root. The API will use port 4000 by default; `npm run start:backend` starts it without the development watcher.

## Run the whole system

Install dependencies and configure the backend once from the repository root:

```powershell
npm --prefix frontend install
npm --prefix backend install
Copy-Item backend\.env.example backend\.env
# Set SROT_JWT_SECRET in backend\.env to a private value of at least 32 characters.
npm --prefix backend run db:migrate
npm --prefix backend run db:seed
```

Start each service in a separate terminal from the repository root:

```powershell
npm run dev:backend
```

```powershell
npm run dev
```

The frontend defaults to mock mode. To use the API, set `VITE_USE_MOCK=false` and `VITE_API_URL=http://localhost:4000/api` in `frontend/.env`; the backend CORS origin defaults to `http://localhost:5173`.

Quick demo login buttons are enabled in development with `VITE_DEMO_LOGIN=true` in `frontend/.env.development`. Set `VITE_DEMO_LOGIN=false` to hide them; production builds use this setting by default and exclude the demo account credentials.
