# Srot Chain frontend

Vite-powered vanilla JavaScript frontend for the Srot Chain traceability app.

## Setup

Requirements: Node.js 20.18 or newer and npm.

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Use the local Vite URL for development. Camera and geolocation APIs work on
`localhost`; on a phone, use an HTTPS development tunnel or a trusted local
HTTPS server. A plain LAN HTTP address does not provide a secure camera context.

## Environment variables

| Variable                | Default                     | Description                                                                        |
| ----------------------- | --------------------------- | ---------------------------------------------------------------------------------- |
| `VITE_USE_MOCK`         | `true`                      | Use deterministic in-browser demo data when `true`; set to `false` to use the API. |
| `VITE_API_URL`          | `http://localhost:4000/api` | Base URL for the real API adapter.                                                 |
| `VITE_CONTRACT_ADDRESS` | empty                       | Optional deployed contract address for the configured network.                     |

Mock mode is intended for local demos. Real mode sends authenticated requests to
`VITE_API_URL`; the backend must be running and configured before using it.

## Offline behavior

The service worker caches the app shell and static same-origin assets after an
online visit. Checkpoints created while offline are saved in IndexedDB and
synced when connectivity returns for the same signed-in user. A checkpoint that
has not synced remains queued on that browser.

## Commands

```powershell
npm run dev
npm run build
npm run preview
npm run lint
npm run format
```

`lint` runs ESLint and checks that Hindi and Marathi dictionaries contain every
English translation key. `format` applies the repository Prettier configuration.

## Folder map

- `src/main.js` — app bootstrap, global browser events, form handling, and offline sync.
- `src/router.js` — hash routing, role navigation, page rendering, and shared UI.
- `src/actions.js` — user-triggered actions and form handlers.
- `src/services/api.js` — mock and real API adapters.
- `src/data/mockDb.js` — demo users, batches, checkpoints, and relative seed dates.
- `src/pages/` — authentication and role-specific page modules.
- `src/components/` — shared UI such as QR scanning, maps, evidence, and QR output.
- `src/utils/` — formatting, validation, location, IndexedDB queue, and lazy library loaders.
- `src/i18n/` — English, Hindi, and Marathi dictionaries and language selection.
- `src/styles/` — design tokens, base rules, components, and page styles.
- `public/` — PWA manifest, icons, and service worker.
- `scripts/` — project checks used by lint.

## Add a page

1. Add the page renderer in the relevant `src/pages/<role>/` module, or follow the
   existing page-rendering pattern in `src/router.js`.
2. Register the page in `NAV` and the role's page-function map in `src/router.js`.
3. Keep data access in `src/services/api.js`; render loading, empty, and error states.
4. Add English keys to `src/i18n/en.json` and matching Hindi and Marathi keys.
5. Add any actions or form handlers to `src/actions.js`, and validate with
   `npm run lint` and `npm run build`.

## Screenshots

_Screenshot placeholder — add approved desktop and mobile captures here._
