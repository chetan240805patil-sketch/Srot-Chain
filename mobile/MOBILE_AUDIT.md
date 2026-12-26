# Srot Chain Mobile Audit

This audit maps the current web routes and features to planned Flutter screens. Status is Phase 0/planned only.

| Web screen/feature | Flutter planned screen | Repository methods | Permission/immutability notes | Phase/status |
|---|---|---|---|---|
| Login | `features/auth/login_page.dart` with native scroll story, role picker and session restore | `auth.login`, `auth.me`, `verify.lookup` | Public Verify Batch; no edit/delete controls | Planned |
| Registration | `features/auth/register_page.dart` and registration received page | `auth.register` | Pending approval; role-specific registration fields | Planned |
| Verify Batch | `features/verify/verify_page.dart`, with QR scanner and manual ID | `verify.lookup`, `checkpoints.listFor` | Public read-only; Back to origin/fallback dashboard/login | Planned |
| Farmer dashboard | `features/farmer/dashboard_page.dart` | `produceBatches.list`, `inputBatches.list`, `payments.list`, `disputes.list`, `analytics.summary` | Live status, payments, disputes only; no history edit | Planned |
| Input Shipments | `features/farmer/input_shipments_page.dart` | `inputBatches.list/get`, `inputBatches.confirmReceipt`, `checkpoints.listFor` | Farmer confirms received quantity; immutable after confirmation | Planned |
| Produce Batches | `features/farmer/produce_batches_page.dart` | `produceBatches.list/get/status` | Farmer cannot edit original record | Planned |
| Create Produce Batch | `features/farmer/create_produce_page.dart` | `produceBatches.create`, `verify.lookup` | Generated QR; declared quantity and grade | Planned |
| Farmer Payments | `features/farmer/payments_page.dart` | `payments.list` | Read-only for farmer; payment ledger unchanged by this role | Planned |
| Farmer Disputes | `features/farmer/disputes_page.dart` | `disputes.list/raise/review`, `produceBatches.get` | Farmer may raise but may not resolve or rewrite evidence | Planned |
| Market Prices | `features/farmer/market_page.dart` | `market.prices` | Chart with en-IN formatting | Planned |
| Distributor dashboard | `features/distributor/dashboard_page.dart` | `inputBatches.list`, `analytics.summary` | Dashboard only | Planned |
| Create Input Batch | `features/distributor/create_input_page.dart` | `inputBatches.create` | New records only | Planned |
| Assignments | `features/distributor/assignments_page.dart` | `inputBatches.list/get/assign`, `users.list` | Assign after creation; lock once dispatched | Planned |
| Dispatch History | `features/distributor/dispatch_history_page.dart` | `inputBatches.list/get`, `checkpoints.listFor` | Read-only after dispatch | Planned |
| Transporter Deliveries | `features/transporter/dashboard_page.dart` | `inputBatches.list`, `produceBatches.list`, `checkpoints.listFor` | Scan/list assigned movements only | Planned |
| Scan Checkpoint | `features/transporter/scan_checkpoint_page.dart` | `checkpoints.scan`, `verify.lookup`, QR scanner, geolocator | Pickup/transit/delivery only; quantity/contents immutable | Planned |
| Routes | `features/route_map/route_map_page.dart` and transporter route page | `produceBatches.get`, `inputBatches.get`, `checkpoints.listFor`, `checkpoints.ping` | GPS permission; route data from repository; text fallback | Planned |
| Live GPS sharing | shared route-map widgets/service | `checkpoints.ping` live stream | Foreground only in initial implementation; no background location | Planned |
| Factory dashboard | `features/factory/dashboard_page.dart` | `produceBatches.list/status`, `payments.list`, `analytics.summary` | Receive/grade/payment summaries only | Planned |
| Receive & Grade | `features/factory/receive_grade_page.dart` | `produceBatches.receive`, `checkpoints.listFor`, `disputes.list` | Actual quantity/grade; >5% mismatch auto-opens dispute; no farmer-record edits | Planned |
| Factory Payments | `features/factory/payments_page.dart` | `payments.list/markPaid` | Mark paid only; pending amounts/payment history remain ledger records | Planned |
| Supplier History | `features/factory/supplier_history_page.dart` | `produceBatches.list/get`, `checkpoints.listFor` | Read-only supplier records | Planned |
| Admin dashboard | `features/admin/dashboard_page.dart` | `analytics.summary`, `chain.status`, `activity.list`, `disputes.list` | Read-only governance overview | Planned |
| User/approval management | `features/admin/users_page.dart` and approvals page | `users.pending/list/approve/reject/suspend/activate` | Registration decisions; no ledger edit/delete controls anywhere | Planned |
| All Batches | `features/admin/all_batches_page.dart` | `inputBatches.list/get`, `produceBatches.list/get` | Read-only view of everything | Planned |
| Admin Disputes | `features/admin/disputes_page.dart` | `disputes.list/review/resolve`, verify/checkpoint/receipt review data | Side-by-side evidence, immutable hashes, off-chain notes only | Planned |
| Analytics | `features/admin/analytics_page.dart` | `analytics.summary`, `activity.list`, chart data | Theme-aware fl_chart dashboards | Planned |
| Activity | `features/admin/activity_page.dart` | `activity.list`, `chain.status` | Read-only immutable activity | Planned |
| Blockchain information | `shared/widgets/blockchain_info_panel.dart` | Every repository object exposes chain fields; `chain.status` | Copy/open explorer, deterministic mock tx, visible simulated label | Planned |
| Theme settings | `app/theme.dart`, shared app shell | `shared_preferences` only | Theme key is `srot-chain-theme`; system default | Planned |
| Loading/empty/error | `shared/widgets/loading_skeleton.dart`, `empty_state.dart`, `error_state.dart` | Each repository call handles async states | Retry required where operation fails | Planned |
| Role badge/status chip | `shared/widgets/role_badge.dart`, `status_chip.dart` | Derived presentation data | Hidden unauthorized actions, role guards | Planned |

## Navigation and role guards

- Public: login, registration, registration received, Verify Batch.
- farmer: dashboard, input shipments, produce batches, create batch, payments, disputes, market prices.
- distributor: dashboard, create input batch, assignments, dispatch history.
- transporter: dashboard/deliveries, scan checkpoint, routes.
- factory: dashboard, receive & grade, payments, supplier history.
- admin: dashboard, users, approvals, all batches, disputes, analytics, activity.

Role guards must prevent route access and screen entry for forbidden roles. Forbidden actions are hidden, not merely disabled.

## Release items still pending after Phase 0

Package installation and assets, Android/iOS permissions, repository implementations, mock parity, auth/session restoration, route guards, fonts, QR/maps/scanners, GPS, charts, tests, golden tests, launcher/splash configuration, signing commands, and final status updates.
