# Project: Srot Chain
Srot Chain is a role-based, blockchain-backed farm-to-factory traceability platform for a 7th-semester major project. Name is always written "Srot Chain" in UI text, "srot-chain" in code/ids/keys, "SROT" for env var prefixes. Never revive the retired project name.

## Roles
farmer, distributor, transporter, factory, admin.
- Farmer: confirm input receipt, create produce batch, see live status & payments, raise disputes. Cannot edit history.
- Distributor: create/assign/dispatch input batches. Cannot edit after dispatch.
- Transporter: scan checkpoints (pickup/transit/delivery), log GPS pings. Cannot change batch quantity/contents.
- Factory: receive & grade produce, record payment. Cannot edit the farmer's original record.
- Admin: approve registrations, view everything, resolve disputes. Admin can NEVER edit or delete a ledger transaction � the UI must have no edit/delete controls for batches, checkpoints, receipts or payments.

## Flows
A) Input: distributor creates batch -> assigns to farmer (dispatch) -> transporter scans pickup -> transporter scans delivery -> farmer confirms receipt (enters received quantity).
B) Produce: farmer creates batch (declared qty/grade) + QR -> transporter pickup/transit/delivery -> factory records actual qty/grade -> if |received-declared|/declared > 5% auto-open dispute, else create pending payment -> factory marks paid.
C) Dispute: farmer or factory raises -> admin sees both sides side-by-side with on-chain hashes -> admin writes resolution notes (OFF-chain metadata only; original records stay untouched).

## Tech rules
- Frontend: Vite + vanilla JS ES modules (no framework unless told). Libraries: lucide, leaflet, qrcode, chart.js, html5-qrcode. Pin exact versions in package.json; no `@latest`, no CDN script tags.
- All data access goes through `src/services/api.js`. Pages NEVER read or mutate a global DB directly.
- `api.js` has a mock adapter (`VITE_USE_MOCK=true`) and a real adapter (`VITE_API_URL`). Every function is async and returns the same shape in both modes.
- Every page must render loading, empty, and error states.
- Keep the existing design tokens (CSS variables), fonts (Fraunces / Inter / JetBrains Mono), light/dark themes and the green/amber/blue/red/violet palette. Do not redesign.
- Escape all user-provided text before inserting into HTML (use the existing `esc()` helper).
- Mobile first for transporter and farmer screens (min width 360px).
- Use ISO timestamps; display with en-IN locale; currency in INR.
- Blockchain values shown in the UI: `txHash`, `blockNumber`, `contractAddress`, `network = "Polygon Amoy"`, `explorerUrl`. In mock mode generate deterministic fake hashes, and label them "simulated".
- Comment non-obvious logic. No dead code. Small functions.