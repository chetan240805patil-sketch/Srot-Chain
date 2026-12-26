# Migration Audit

Audit scope: source-of-truth rules in `CLAUDE.md`, `README.md`, `.cursorrules`, root and frontend `package.json`, the current `legacy/index.html`, and the Vite frontend implementation.

## Frontend shell comparison

| Item | Legacy | frontend/index.html | Action |
|---|---|---|---|
| Title | `Srot Chain — Public Verification` | `Srot Chain — Farm-to-Factory Traceability` | Change frontend title exactly to `Srot Chain`. Legacy wrapper may remain unchanged for now. |
| Language | `lang=en` | `lang=en` | Change frontend shell to `lang=en-IN`. |
| Viewport | Complete width/scale/viewport-fit metadata | Complete width/scale/viewport-fit metadata | Passes shell audit; test at 360px and larger widths. |
| Theme bootstrap | No bootstrap; wrapper light-only | `data-theme="light"` plus module bootstrap after HTML parsing | Add inline head script using `srot-chain-theme` before first paint. |
| Theme storage | No saved app theme | Existing app keys include `srot-theme`/legacy key migration | Standardize the new key while retaining migration fallback. |
| Theme color | `#2F6B3C` | `#2F6B3C` | Keep existing colour. |
| Fonts | Inter fallback only in wrapper controls | Google Fonts CDN for Fraunces, Inter and JetBrains Mono; Noto npm package | Meets requested font sources; verify no redesign or font flash. |
| Module entry | No app module | `<script type="module" src="./src/main.js"></script>` | Change requested module entry to `/src/main.js`; no CDN scripts. |
| App mounts | Iframe and Back control | `#connection-banner`, `#app`, `#toast-root`, `#modal-root` | Add skip link and aria-live/focus semantics to shell mounts. |
| Toast live region | No frontend toast in wrapper | Toast root has no `aria-live` attribute in shell HTML | Add `role=status`, `aria-live=polite` or `aria-live=assertive` semantics. |
| Skip link | Not present | Not present | Add a visible-on-focus skip link to `#app`. |
| PWA metadata | No manifest link | Favicon, apple icon, manifest and web-app meta present | Verify manifest name/icons/theme and service worker scope. |
| Back-to-dashboard | Explicit fixed Back to dashboard link outside the iframe | Frontend Verify also has an in-app origin-aware return control | Legacy wrapper should remain untouched until parity verification; audit origin return behavior in frontend. |

## Initial audit status

| Feature/Requirement | In legacy index? | In frontend/? | Action needed |
|---|---:|---:|---|
| Legacy monolith baseline | **No — legacy/index.html is now a compatibility wrapper that embeds the Vite app and links back to it** | Yes, implemented as modular Vite code | Recovery of the original single-file app is needed before line-for-line parity can be proved. Do not change the legacy file until parity is verified. |
| Login and role authentication | Unknown; original monolith unavailable | Yes — mock login/register with approved/rejected/pending states | Verify role guards and real-adapter parity across every auth endpoint. |
| Registration for every role | Unknown; original monolith unavailable | Yes — shared registration page with role selection and documents | Verify the real API request contract and field parity. |
| Public Verify landing and lookup | Unknown; original monolith unavailable | Yes — `#/verify`, `#/verify/:batchId`, public lookup, landing steps, friendly states | Keep public routes separate from authenticated calls. |
| Farmer Dashboard | Unknown; original monolith unavailable | Yes — `farmer-dash` with summary/dashboard actions | Keep immutable history; audit loading/empty/error behavior. |
| Farmer Input Shipments | Unknown; original monolith unavailable | Yes — assigned inputs, confirmation flow, receipt records | Verify all shipment states and mismatch confirmation behavior. |
| Farmer Create/Produce Batches | Unknown; original monolith unavailable | Yes — create produce page and batch list; QR generation | Add or verify any role/page gap against the original behavior where recovery permits. |
| Farmer Payments | Unknown; original monolith unavailable | Yes — payment list/status and pending/paid details | No payment edits/deletes; hide mutations until allowed. |
| Farmer Disputes | Unknown; original monolith unavailable | Yes — farmer dispute creation/listing | Verify cannot edit existing history and side-by-side evidence. |
| Farmer Market Prices | Unknown; original monolith unavailable | Yes — market page with relative seeded dates and chart | Verify chart empty/loading/error states. |
| Distributor Dashboard | Unknown; original monolith unavailable | Yes — distributor dashboard | Verify role guard and loading/empty/error states. |
| Distributor Create Input Batch | Unknown; original monolith unavailable | Yes — create input batch action | Verify assignment/dispatch transitions cannot be edited after dispatch. |
| Distributor Assignments | Unknown; original monolith unavailable | Yes — assignment and dispatch UI | Hide edit/delete controls after dispatch; verify API role enforcement. |
| Distributor Dispatch History | Unknown; original monolith unavailable | Yes — read-only dispatch history view | Verify immutable presentation. |
| Transporter Deliveries Dashboard | Unknown; original monolith unavailable | Yes — transporter dashboard | Verify mobile 360px usability and loading/empty/error states. |
| Transporter Scan Checkpoint | Unknown; original monolith unavailable | Yes — pickup/transit/delivery scanning and checkpoint logging | Verify sequence, quantity immutability, camera fallback, HTTPS message, IndexedDB queue. |
| Transporter Routes | Unknown; original monolith unavailable | Yes — route/map page | Verify Leaflet map empty/error behavior and mobile layout. |
| Factory Dashboard | Unknown; original monolith unavailable | Yes — factory dashboard | Verify role guard and loading/empty/error states. |
| Factory Receive & Grade | Unknown; original monolith unavailable | Yes — produce receipt and grade entry | Verify declared farmer record cannot be edited; mismatch dispute behavior. |
| Factory Payments | Unknown; original monolith unavailable | Yes — record/update payment actions where permitted | Verify payment mutations remain blocked during an open dispute and no admin edits exist. |
| Factory Supplier History | Unknown; original monolith unavailable | Yes — supplier/receipt history | Verify read-only presentation. |
| Admin Dashboard/System Health | Unknown; original monolith unavailable | Yes — admin dashboard with system health and chain write status | Verify mock pending/failed write counts and Retry behavior. |
| Admin Users | Unknown; original monolith unavailable | Yes — role filter, search, wallet, joined/status, approve/reject/suspend | No delete; wallet address has no edit control; verify real-adapter parity. |
| Admin Approvals | Unknown; original monolith unavailable | Yes — detail drawer, documents, reject reason | Verify rejected reason is stored and displayed to applicant. |
| Admin All Batches ledger | Unknown; original monolith unavailable | Yes — read-only ledger with type/status/date/farmer/mismatch filters and CSV export | Lock icon/tooltip, no edit/delete controls; verify CSV exports visible rows. |
| Admin Disputes | Unknown; original monolith unavailable | Yes — dispute list and resolution UI | Verify side-by-side evidence, on-chain hashes, off-chain resolution notes only; no ledger mutation. |
| Admin Analytics | Unknown; original monolith unavailable | Yes — mismatch, delivery, resolution, payment and receipt chart data | Verify every chart empty state and lazy loading behavior. |
| Admin Activity | Unknown; original monolith unavailable | Yes — activity feed with signer and transaction links | Verify every event signer name, role, short wallet and tx link. |
| Flow A — input batch | Unknown; original monolith unavailable | Partial/implemented in mock API | Verify distributor create/assign/dispatch → transporter pickup/delivery → farmer receipt confirmation end-to-end in mock/real modes. |
| Flow A >5% mismatch dispute | Unknown; original monolith unavailable | Yes in shared receipt rules/mock API | Verify discrepancy applies strict `> 5%`, not `>= 5%`, and grade downgrade behavior is independent. |
| Flow B — produce batch | Unknown; original monolith unavailable | Implemented in mock API/UI | Verify create produce → checkpoints → factory receipt → pending payment → paid. |
| Flow B auto-dispute at >5% | Unknown; original monolith unavailable | Yes — centralized `evaluateReceipt()` and mock dispute creation | Verify receipt mismatch and grade downgrade create/open exactly one dispute and block payment. |
| Flow B 7.5% shortfall / admin resolution | Unknown; original monolith unavailable | Implemented in mock API; browser QA fixture exists | Verify payment stays blocked until an admin resolves the dispute. |
| Flow C — farmer/factory raise dispute | Unknown; original monolith unavailable | Yes in mock API/UI | Verify duplicate/open-dispute prevention and role restrictions. |
| Flow C — side-by-side admin review | Unknown; original monolith unavailable | Partial/implemented dispute detail | Verify farmer/factory sides, original records, and on-chain hashes are visible without edit/delete controls. |
| Flow C — off-chain resolution notes | Unknown; original monolith unavailable | Partial/implemented | Verify resolution notes remain off-chain and never alter original batch/checkpoint/receipt/payment records. |
| QR creation for produce batches | Unknown; original monolith unavailable | Yes — QR component | Verify generated links use `/verify/:batchId` and exact batch IDs. |
| QR scanning with manual fallback | Unknown; original monolith unavailable | Yes — html5-qrcode scanner plus manual input | Verify unavailable camera/HTTP status message and HTTPS/LAN guidance. |
| GPS pings | Unknown; original monolith unavailable | Yes — browser GPS/manual location/live location components | Verify no transporter can change quantity/content and queued sync uses authenticated user ownership. |
| Leaflet checkpoint map | Unknown; original monolith unavailable | Yes — lazy-loaded Leaflet, public/result and route maps | Verify map containers are not recreated unnecessarily and missing GPS gets an empty state. |
| Chart.js charts | Unknown; original monolith unavailable | Yes — lazy-loaded Chart.js and admin/market charts | Verify no chart renders for empty datasets and cleanup occurs on page changes. |
| Blockchain fields | Unknown; original monolith unavailable | Yes — `txHash`, block, contract address, network, explorer | Verify all UI field names/values and Links; normalize `txHash` presentation where APIs return `tx` objects. |
| Mock mode simulated label | Unknown; original monolith unavailable | Yes — `CHAIN.simulated`, blockchain panel and mock hash generation | Preserve deterministic fake hashes and Simulated labels; verify real mode has no simulated label. |
| Network Polygon Amoy | Unknown; original monolith unavailable | Yes — `CHAIN.network = Polygon Amoy`, chain ID 80002, Amoy explorer | Verify no other network is advertised accidentally. |
| Loading state every page | Unknown; original monolith unavailable | Partial — shared loading cards and some async page states | Audit every role page/API call; replace missing/partial states. |
| Empty state every page | Unknown; original monolith unavailable | Partial — shared `empty()` and page-specific empty messages | Audit every table/list/chart/map; add consistent empty state where missing. |
| Error state every page | Unknown; original monolith unavailable | Partial — shared error card and global API error handling | Add page-level retry/error behavior for any async path that lacks it. |
| Public Verify loading/empty/error | Unknown; original monolith unavailable | Yes — skeleton, not-found, invalid-format and load-error states | Verify no authenticated endpoints are called for public lookup. |
| Verify integrity card | Unknown; original monolith unavailable | Yes — compares on-chain/computed hash and Ctrl+Shift+T mock corruption toggle | Verify mismatch field highlighting and live hidden toggle behavior. |
| Verify result sections | Unknown; original monolith unavailable | Yes — summary, journey, map, receipt/payment, dispute, evidence, blockchain fields | Verify photo evidence states and event signer metadata. |
| Verify actions | Unknown; original monolith unavailable | Yes — copy, share, print/PDF, transaction/explorer links | Verify clipboard fallback and print stylesheet. |
| Verify SEO and social metadata | Unknown; original monolith unavailable | Yes — dynamic title and description from batch | Verify reset behavior and routes with no batch. |
| Journey timeline signer attribution | Unknown; original monolith unavailable | Yes — signer name/role/short wallet and transaction link in verify/activity/journey rendering | Verify every event type receives signer metadata and graceful unknown signer fallback. |
| Theme toggle/light/dark | Unknown; original monolith unavailable | Yes — theme state/persistence and dark overrides | Verify contrast and persistence across iframe/legacy wrapper. |
| Design tokens | Unknown; original monolith unavailable | Yes — `tokens.css` and existing green/amber/blue/red/violet palette | Compare legacy values; no redesign. |
| Fonts | Legacy old CSS unavailable | Yes — Inter-like UI via CSS, Fraunces display and JetBrains Mono; Noto Sans Devanagari installed | Verify frontend loads the requested fonts in both themes. |
| `esc()` escaping | Unknown; original monolith unavailable | Yes — shared utility and broad template usage | Audit remaining dynamic HTML sinks, including user-controlled action attributes and API strings. |
| ISO timestamps internally | Unknown; original monolith unavailable | Partial/yes — mock data stores ISO timestamps and formatters use locale | Audit input/date fields and API payloads to prevent date-only/local timezone drift. |
| en-IN display locale / INR | Unknown; original monolith unavailable | Yes — formatters and i18n locale mapping | Verify all amounts use matching locale/currency and no hard-coded dollar formatting remains. |
| Responsive mobile 360px | Unknown; original monolith unavailable | Partial — responsive CSS and mobile classes | Test farmer/transporter at 360, 390, 768, 1280 and fix overflow/bottom-sheet/table-card behavior. |
| Sticky mobile action bar | Unknown; original monolith unavailable | Partial — action styles may exist; not audited across every page | Add/use only for farmer/transporter Scan/Log checkpoint surfaces; do not add features. |
| Tables become cards at mobile width | Unknown; original monolith unavailable | Partial CSS/component implementation | Test every farmer/transporter/admin table, verify readable labels and touch targets. |
| Modals as bottom sheets | Unknown; original monolith unavailable | Partial modal CSS | Verify QR/journey/payment/dispute sheets trap focus, close on Esc and work at 360px. |
| Focus management/accessibility | Unknown; original monolith unavailable | Partial — modal/backdrop, aria-live and buttons exist | Complete icon-only aria-label audit, focus trap, Esc close, focus ring, and 4.5:1 contrast. |
| Status not color-only | Unknown; original monolith unavailable | Partial — badge text/icons used in many places | Audit every status presentation, especially timeline/map/payment/dispute. |
| i18n EN/हिं/मराठी | Unknown; original monolith unavailable | Yes — dictionary parity, switcher, persistence and fallback | Verify missing keys never render raw strings and Devanagari strings fit controls. |
| PWA manifest | Unknown | Yes — manifest and app shell | Verify icons and install metadata; keep current manifest name. |
| Service worker/app-shell caching | Unknown | Yes — service worker registered | Verify cache scope and poor-connectivity login/read behavior. |
| Offline scanner queue | Unknown | Yes — IndexedDB queue + sync/retry/banner | Verify queue survives reload, owner isolation, photo blobs and sync state. |
| Debounced search | Unknown | Partial — some searches/search handlers | Add audit for every search field; avoid stale debounce callbacks. |
| Relative seed dates and today-ended market series | Unknown | Yes — mock data refresh at startup | Verify after midnight/reload and timezone behavior. |
| ESLint lint script | Unknown | Yes — frontend lint script + i18n parity script | Run lint at audit verification; no feature implementation should introduce warnings. |
| Prettier format script | Unknown | Yes — frontend format script | Run format only on requested implementation chunks and inspect unrelated diffs. |
| Frontend README | Unknown | Yes — `frontend/README.md` exists | Verify setup, env vars, mock/real mode, folder map and screenshots placeholder match current code. |
| QA checklist | Unknown | Yes — `docs/QA-checklist.md` exists | Extend with any migration parity failures found after legacy recovery. |
| No retired project name | Unknown; legacy wrapper has no retired name found | Yes — search found no retired name in frontend source currently | Re-run repository-wide source search after implementation, excluding dependencies/build output. |
| No CDN script tags | Legacy wrapper has no external script tag; original unavailable | Yes — frontend index uses npm module entry; no CDN `<script>` found in audited app shell | Remove any CDN script tags if found outside the app shell; dependency packages may contain docs/examples but are not app runtime. |
| No `@latest` in app dependencies/scripts | Original unavailable | Yes — exact pinned versions in frontend package dependencies | Dependency/documentation files under node_modules are excluded; verify manifest contains no ranges or `@latest`. |
| No direct page access to global DB | Pages never see legacy-style global DB | Yes — router/pages call `api.*`; only `services/api.js` imports/uses mock DB | Keep every future page implementation behind `api.js`; no page import of mockDb.js. |
| No admin/edit/delete ledger controls | Legacy wrapper contains none | Partial/yes for visible implementation — no obvious edit/delete text found in admin ledger markup | Audit generated/payment forms and verify admin cannot edit/delete batch/checkpoint/receipt/payment records. |
| No distributor edit after dispatch | Unknown | Partial — API checks dispatch state; UI audit needed | Hide controls, not just disable; enforce API transition rules for every role. |
| No farmer edit of history | Unknown | Partial — UI/API should expose create/confirm actions only | Audit page markup/actions and API mutations. |
| No transporter quantity/content edits | Unknown | Partial — scan API should accept checkpoint fields only | Audit payload allowlist and hide batch quantity/content controls. |
| No factory edit of farmer original | Unknown | Partial — receipt is separate record, API separation exists | Verify receive/grade cannot mutate produce batch declared fields. |
| Admin cannot edit/delete ledger transaction | Unknown | Partial — all-batches ledger has export/filter/lock UI, mock/admin APIs reject/omit mutation methods | Confirm no generated modal/table action can target ledger record mutation and API has no admin mutation endpoint for these records. |

## Current audit findings

1. **Parity baseline missing:** `legacy/index.html` is not the original single-file application. It currently redirects/embeds the Vite Verify route, so the original legacy screen inventory and behavior can no longer be compared without another copy, Git history, or an attachment.
2. **Frontend is feature-rich but monolithic:** role pages are mostly implemented as functions inside `frontend/src/router.js`, with auth files split out. The requested `frontend/src/pages/<role>/*.js` structure is not fully present.
3. **API boundary is largely centralized:** mock DB access is contained in `frontend/src/services/api.js` and `frontend/src/data/mockDb.js`; audited role pages call `api.*` rather than importing the DB.
4. **Mock/real adapter foundation exists:** `USE_MOCK`, `API_URL`, async mock operations and HTTP fallback are present. Every mock operation contract needs endpoint-level parity verification against `VITE_API_URL` and real-mode shape consistency.
5. **Flow rules exist in shared code/API:** mismatch threshold code uses a strict >5% check and independent grade downgrade detection. QA coverage exists, but final parity verification still needs endpoint-by-endpoint verification.
6. **Blockchain presentation exists:** Polygon Amoy, contract address, hashes, blocks, timestamp, explorer links and simulated mode are implemented.
7. **Violation scan result:** no retired project name, project CDN scripts, direct page-to-DB imports, or obvious edit/delete controls were found in the active frontend source audited. The monolith and node_modules cannot be used to assert old behavior/parity.
8. **Loading/empty/error, mobile, accessibility, and role-page audit remain incomplete:** shared primitives exist, but each requirement needs a screen-by-screen final pass after parity implementation.
9. **No feature code was changed in this audit step.** Only audit findings are being recorded.

## Final status

Pending implementation and verification. Final status will be updated row-by-row after STEP 2 and STEP 3.

## Intentionally left undone

- Original legacy feature-by-feature parity remains intentionally undone pending recovery of the original single-file `legacy/index.html` from source history or backup.
- Screen-by-screen parity edits are not being made in this audit-only step.
