# Srot Chain API Contract

This contract mirrors `frontend/src/services/api.js`. Mobile repositories must expose the same methods and return shapes in mock and real modes. Every method is asynchronous.

Errors in both modes should be normalized to `status`, `message`, and optional `details`/`code` fields. Public verification requires no authentication. All blockchain-bearing objects include `network = "Polygon Amoy"` when applicable; mock tx/block data is deterministic and labelled simulated.

## `api.auth`

- `register(payload)`: payload contains `name`, `email`, `password`, `phone`, `role`, `region`, optional role fields/documents. Returns `{ message, user }`.
- `login(email, password)`: returns `{ user, accessToken }` or `{ status/state, message }` for pending/rejected/suspended outcomes.
- `me()`: returns `{ user }`.
- `logout()`: returns `{ success: true }`.

## `api.users`

- `pending()`: pending registration array.
- `approve(id)`: returns the approved user object.
- `reject(id, reason)`: returns `{ id, rejected: true, rejectionReason }`.
- `suspend(id)`: returns the suspended user object.
- `activate(id)`: returns the active user object.
- `list()`: admin-only active user array; returns other approved users according to role scope when exposed.

## `api.inputBatches`

- `list()`: role-filtered input batch array.
- `get(id)`: input batch object or not-found error.
- `create(payload)`: payload contains batch product/type/certificate/quantity/unit/manufacturing and expiry fields plus optional assignment metadata. Returns the created batch.
- `assign(id, payload)`: payload contains `farmerId`, `transporterId`, and assigned quantity. Returns the assigned/dispatched batch.
- `confirmReceipt(id, payload)`: payload contains `qtyReceived` and optional note. Returns `{ batch, receipt, mismatch }`.

## `api.produceBatches`

- `list()`: role-filtered produce batch array.
- `get(id)`: produce batch object.
- `create(payload)`: payload contains crop, declared quantity, unit, grade, destination, and optional pickup metadata. Returns the batch with QR data/transaction fields.
- `status(id)`: returns status summary: status, checkpoints, receipt, payment, dispute and blockchain summary as applicable.
- `receive(id, payload)`: payload contains actual quantity/`qty`, grade, and optional evidence. Returns `{ batch, receipt, mismatch, dispute, payment }`; mismatch threshold is > 5% and creates/returns an auto-opened dispute.

## `api.checkpoints`

- `scan(payload)`: payload contains `batchId`, `batchType`, checkpoint `type` (`pickup`, `transit`, `delivery`), GPS coordinates, accuracy, optional photo/evidence. Returns checkpoint object with timestamp and transaction/blockchain fields.
- `ping(batchId, gps)`: GPS `{ lat, lng, accuracy }` or equivalent; returns the live ping object.
- `listFor(batchId)`: returns checkpoints sorted by ISO timestamp.

## `api.payments`

- `list()`: role-filtered payment array.
- `create(payload)`: payload contains batch ID and amount/status metadata. Returns pending payment object.
- `updatePending(id, payload)`: returns updated pending payment; never edits a paid or ledger-finalized payment.
- `markPaid(id, payload)`: payload contains payment reference/evidence metadata. Returns paid payment object with transaction/blockchain fields.

## `api.disputes`

- `list()`: role-filtered dispute array.
- `raise(payload)`: payload contains batch ID, category, reason, and optional photo/evidence. Returns dispute object.
- `review(id)`: returns `{ dispute, batch, batchType, receipt, farmer, factory, checkpoints }`.
- `resolve(id, payload)`: payload contains resolution notes, outcome, and optional adjusted amount. Returns resolved dispute. Original batch/checkpoint/receipt/payment records are unchanged.

## `api.notifications`

- `list()`: notification array.
- `markRead(id)`: returns `{ id, read: true }`.
- `markAllRead()`: returns `{ ok: true }`.

## `api.market`

- `prices(crop?)`: no crop returns crop-name to price-series map. With crop returns `{ crop, prices }`; the web adapter additionally adds `dates` covering the series. Returns `{ ...result, dates }`.

## `api.verify`

- `lookup(batchId)`: public read-only lookup. Returns `{ batch, batchType, checkpoints, receipt, payment, dispute, events, onChainRecord, onChainHash, computedHash, differingFields, latestPing }`.
- `toggleDemoCorruption()`: mock-only demo integrity toggle. Returns `{ corrupted, batchId, field? }`; real mode returns forbidden/403.

## `api.chain`

- `status()`: returns `{ network, chainId, blockNumber, simulated, lastEventSyncedAt, pendingWrites, failedWrites }`.
- `retryFailedWrites()`: returns `{ retried }` after retrying failed demo writes.

## `api.analytics`

- `summary()`: returns mismatch counts, farmer/factory mismatch counts, average delivery hours, delivery sample size, average dispute resolution hours, resolved dispute count, payment counts, and input receipt metrics.

## `api.activity`

- `list()`: admin activity/event array with signer and ledger metadata.

## Shared types

The web normalizes ISO timestamps (`at`, `createdAt`, `raisedAt`, `resolvedAt`, and similar fields). Role objects use `id`, `name`, `email`, `role`, `status`, `phone`, optional wallet/region metadata. GPS uses `lat`, `lng`, optional `accuracy` and `source`. QR payload identifies batch ID/type. Blockchain fields use `txHash`, `blockNumber`, `contractAddress`, `network`, and `explorerUrl` when displayed; payment/checkpoint objects may retain the web's legacy `tx`/`block` aliases internally but repositories must expose the canonical fields for Flutter UI.
