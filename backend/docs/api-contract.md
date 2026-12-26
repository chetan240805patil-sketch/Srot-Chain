# Srot Chain REST API Contract

Base URL: `http://localhost:4000/api`. JSON successes are returned directly in the method-specific shape used by the frontend adapter (not wrapped in `{ "data": ... }`). Every error uses `{ "error": { "message": string, "details"?: unknown, "code"?: string } }`.

Authenticated routes use `Authorization: Bearer <JWT>`. JWTs expire after two hours. All timestamps are ISO 8601 UTC. Currency amounts use INR; persisted amounts are integer paise. All ledger writes have deterministic simulated chain fields: `txHash`, `blockNumber`, `contractAddress`, `network: "Polygon Amoy"`, `explorerUrl`, and `simulated: true`.

## Status and authentication

| Method | Path | Access | Request | Success response |
|---|---|---|---|---|
| `GET` | `/health` | Public | none | `{ status: "ok", service, timestamp }` |
| `POST` | `/api/auth/register` | Public | `{ name, email, password, phone, role, region?, role-specific profile fields? }`; roles are farmer, distributor, transporter, factory | `201 { message, user }`; user is pending approval |
| `POST` | `/api/auth/login` | Public; rate-limited | `{ email, password }` | `{ user, accessToken }`; invalid credentials and unavailable accounts return the same generic error |
| `GET` | `/api/auth/me` | Any approved role | none | `{ user }` |
| `POST` | `/api/auth/logout` | Any approved role | none | `{ success: true }` |

Validation errors return `422`, invalid login returns `401`, and rate limits return `429`.

## Users

| Method | Path | Allowed role | Request | Success response |
|---|---|---|---|---|
| `GET` | `/api/users` | Admin; distributor sees approved farmers and transporters | none | User array (password hashes are never returned) |
| `GET` | `/api/users/pending` | Admin | none | Pending registration array |
| `POST` | `/api/users/:id/approve` | Admin | none | `{ user }` |
| `POST` | `/api/users/:id/reject` | Admin | `{ reason }` (5–2000 chars) | `{ id, rejected: true, rejectionReason }` |
| `POST` | `/api/users/:id/suspend` | Admin | none | User object |
| `POST` | `/api/users/:id/activate` | Admin | none | User object |

## Input batches (Flow A)

| Method | Path | Allowed role | Request | Success response |
|---|---|---|---|---|
| `GET` | `/api/input-batches` | Admin, distributor, assigned transporter, assigned farmer | none | Visible batch array |
| `POST` | `/api/input-batches` | Distributor | `Idempotency-Key` header; `{ product, qty, unit?, type?, cert?, mfg?, exp?, farmer? }` | `201` input batch |
| `GET` | `/api/input-batches/:id` | Admin or batch party | none | Input batch |
| `POST` | `/api/input-batches/:id/assign` | Owning distributor | `{ farmerId, transporterId, qtyAssigned }` | Dispatched input batch; locked against further batch edits |
| `POST` | `/api/input-batches/:id/confirm-receipt` | Assigned farmer | `Idempotency-Key` header; `{ qtyReceived, note? }` | `{ batch, receipt, mismatch }` |

The batch must be dispatched before pickup and delivered before the farmer can confirm receipt. Quantity mismatch is evaluated against the assigned quantity, with the strict `> 5%` threshold.

## Produce batches (Flow B)

| Method | Path | Allowed role | Request | Success response |
|---|---|---|---|---|
| `GET` | `/api/produce-batches` | Admin, farmer, assigned factory, assigned transporter | none | Visible batch array |
| `POST` | `/api/produce-batches` | Farmer | `Idempotency-Key` header; `{ crop, declared OR qty, unit?, grade?, dest, pickup? }` | `201` produce batch with `qrPayload` |
| `GET` | `/api/produce-batches/:id` | Admin, transporter, owning farmer, assigned factory | none | Produce batch |
| `GET` | `/api/produce-batches/:id/status` | Authenticated party | none | `{ id, status, latestPing }` |
| `POST` | `/api/produce-batches/:id/receive` | Assigned factory | `Idempotency-Key` header; `{ qtyReceived, gradeReceived, agreedRate? }` | `{ receipt, batch, mismatch, evaluation, gradeDowngrade, dispute, payment }` |

Pickup, transit, and delivery are sequential. A produce batch is claimed by the transporter who records its first pickup; only that transporter can access or scan it afterward. A mismatch strictly greater than 5% creates an open dispute; within tolerance creates a pending payment. All batch state changes after creation are represented by append-only events.

## Checkpoints, GPS, and routes

| Method | Path | Allowed role | Request | Success response |
|---|---|---|---|---|
| `POST` | `/api/checkpoints/scan` | Transporter | `Idempotency-Key` header; `{ batchId, batchType: "input"|"produce", type: "pickup"|"transit"|"delivery", gps: { lat, lng, accuracy?, source? }, photo?: { hash, url?, at? } }` | `201` checkpoint with blockchain fields |
| `GET` | `/api/checkpoints/:batchId` | Admin or batch party | none | Checkpoint array in ISO time order |
| `POST` | `/api/checkpoints/:batchId/ping` | Assigned transporter | `Idempotency-Key` header; `{ gps: { lat, lng, accuracy?, source? } }` | `201` GPS ping with blockchain fields |
| `GET` | `/api/checkpoints/:batchId/ping` | Admin or batch party | none | GPS ping array |
| `GET` | `/api/routes/:batchId` | Admin or batch party | none | `{ batchId, checkpoints, gpsPings }` |

## Receipts and payments

| Method | Path | Allowed role | Request | Success response |
|---|---|---|---|---|
| `GET` | `/api/receipts` | Authenticated batch parties | none | Visible receipt array |
| `GET` | `/api/receipts/:batchId` | Admin or batch party | none | Receipt object |
| `GET` | `/api/payments` | Admin, farmer, factory | none | Visible payment array; amount is INR and `amountPaise` is the stored integer |
| `GET` | `/api/payments/:id` | Admin, related farmer, related factory | none | Payment object |
| `POST` | `/api/payments` | Assigned factory | `Idempotency-Key` header; `{ batchId, amount, rate? }` | `201` pending payment |
| `POST` | `/api/payments/:id/mark-paid` | Owning factory | `Idempotency-Key` header; `{ reference }` | Paid payment state and new chain record |

There are deliberately no `PUT`, `PATCH`, or `DELETE` routes for ledger records. Pending payment amendments are not supported; create a new append-only record when permitted by the dispute outcome.

## Disputes (Flow C)

| Method | Path | Allowed role | Request | Success response |
|---|---|---|---|---|
| `GET` | `/api/disputes` | Admin, related farmer, related factory | none | Visible dispute array |
| `POST` | `/api/disputes` | Farmer or factory who is a batch party | `Idempotency-Key` header; `{ batchId, category, reason }` | `201` dispute |
| `GET` | `/api/disputes/:id/review` | Admin, related farmer, related factory | none | `{ dispute, batch, batchType, receipt, farmer, factory, checkpoints }` |
| `POST` | `/api/disputes/:id/resolve` | Admin | `{ notes (20–4000 chars), outcome? }` | Resolved dispute with off-chain resolution metadata; omitted outcome defaults to `other` |

The resolution writes only to `dispute_resolution_notes`; original ledger rows are not changed. Resolution outcomes accepted: `farmer`, `factory`, `adjusted_payment`, `no_action`, `upheld`, `rejected`, `other`.

## Public verification

| Method | Path | Access | Request | Success response |
|---|---|---|---|---|
| `GET` | `/api/verify/:batchId` | Public; rate-limited | Batch ID in path | Public batch trace, status, checkpoints, public receipt/payment/dispute fields and blockchain proofs; no names, emails, or user profile data |

Not-found responses are `404`; validation errors are `422`; role/ownership failures are `403`; illegal state transitions and duplicate actions are `409`.

## Supporting frontend endpoints

| Method | Path | Allowed role | Success response |
|---|---|---|---|
| `GET` | `/api/chain/status` | Authenticated | `{ network, chainId, blockNumber, simulated, lastEventSyncedAt, pendingWrites, failedWrites }` |
| `POST` | `/api/chain/retry-failed-writes` | Admin | `{ retried }` |
| `GET` | `/api/admin/analytics` | Admin | Analytics summary including mismatch, delivery, dispute, payment, and input receipt metrics |
| `GET` | `/api/admin/activity` | Admin | Immutable activity array |
| `GET` | `/api/notifications` | Authenticated | Notification array: `{ id, title, desc, tone, icon, at, batch, read }` |
| `PATCH` | `/api/notifications/:id/read` | Authenticated | `{ id, read: true }`; notification metadata only, not a ledger record |
| `PATCH` | `/api/notifications/read-all` | Authenticated | `{ ok: true }`; notification metadata only |
| `GET` | `/api/market/prices?crop=:crop` | Authenticated | Crop price data and ISO date labels |

## Consistent errors

- `400`: missing or malformed `Idempotency-Key` on ledger creation, receipt, payment, GPS ping, or checkpoint-scan operations.
- `401`: missing/expired token or generic login failure.
- `403`: role or ownership denied.
- `404`: requested entity not found.
- `409`: invalid transition, duplicate action, or immutable-state conflict.
- `422`: invalid input, with field issue details where available.
- `429`: login or public verification rate limit reached.
- `500`: generic server error; detailed stack traces remain server-side.
