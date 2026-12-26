# Srot Chain Mock QA Checklist

Date: 2026-10-28
Environment: Vite mock mode (`VITE_USE_MOCK=true`), Chromium, `http://127.0.0.1:5174`

Automated runner: `frontend/qa-runner.html`

| Flow / area | Result | Notes |
|---|---|---|
| Flow A: input batch assigned and accepted | PASS | Distributor creates and assigns; transporter completes pickup, transit, and delivery; farmer receives 98/100 within tolerance. |
| Flow A: input receipt mismatch | PASS | 90/100 receipt flags mismatch and creates one open dispute. |
| Flow B: produce receipt and payment | PASS | Delivered batch is received within tolerance; pending payment is created and marked paid with a UTR reference. |
| Flow B: mismatch dispute and adjusted payment | PASS | 92.5/100 is mismatched and opens a dispute; payment creation is blocked; resolution preserves receipt; factory creates a replacement payment entry. |
| Flow C: farmer/factory disputes and admin resolution | PASS | Both parties can raise disputes; a batch rejects a second open dispute; admin resolves. |
| Auth: role registration and approval | PASS | Farmer, distributor, transporter, and factory registrations approve and login successfully. |
| Auth: rejection reason | PASS | Rejected account login reports the stored rejection reason. |
| Auth: admin registration restriction | PASS | Unsupported admin registration is rejected. |
| Auth/role: wrong role cannot access admin directory | PASS | Role guard and API permission checks deny access; no ledger edit/delete controls are rendered. |
| Public: valid and input batch lookup | PASS | Logged-out verification resolves both produce and input batches. |
| Public: invalid ID and tampered record | PASS | Invalid lookup is not found; Ctrl+Shift+T corruption toggle produces and restores integrity mismatch. |
| Offline: checkpoint queue | PASS | Checkpoint queue persists in IndexedDB and queued items can be removed after sync. |
| UI: dark/light, languages, 360px, keyboard, offline | PARTIAL | Static implementation includes theme, EN/हिं/मरा switchers, 360px rules, modal keyboard handling, offline banner and queue. Extended visual/keyboard browser walkthrough is still recommended. |

## Fixes applied during QA

1. Corrected the mock QA produce-batch factory fixture from `u_factory` to the seeded factory ID `u_fact`.
2. Updated wrong-role and payment denial assertions to match the application's actual permission/error text.
3. Made the QA role-guard check safe on the standalone runner page, where `#app` is intentionally absent.

## Repeatable browser QA

1. Start the app with `npm run dev -- --host 127.0.0.1 --port 5174` from `frontend/`.
2. Open `/qa-runner.html`.
3. Wait for the runner to finish; every entry must show `PASS`.
4. Open `/#/verify` in an incognito-style window and confirm lookup and integrity states without login.
5. Repeat critical flows at 360, 390, 768, and 1280px and inspect both themes.
