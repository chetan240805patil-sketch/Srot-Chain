# Srot Chain — Farm-to-Factory Blockchain Traceability Platform
### Technical Specification & Build Blueprint

Srot Chain is the project name used throughout this specification.

---

## 1. Project Summary

Srot Chain is a role-based, blockchain-backed platform that gives farmers a live, tamper-proof view of two supply chains:

- **Inbound**: seeds/fertilizers moving from distributor → farmer
- **Outbound**: harvested produce moving from farmer → factory

Every handoff is logged as an immutable, timestamped, signed record, so no party — including the platform operator — can alter what happened after the fact. This closes the trust gap that currently lets middlemen manipulate quantity, quality, and payment.

---

## 2. Scope

### MVP (build this first)
- Role-based auth (Farmer, Distributor, Transporter, Factory, Admin)
- Input batch creation, dispatch, and receipt confirmation
- Produce batch creation, QR-based checkpoint scanning
- Blockchain-logged transaction trail (permissioned chain or testnet)
- Factory intake with quantity/quality mismatch auto-flagging
- Payment status tracking
- Admin approval + dispute resolution dashboard
- Public "verify this batch" page

### Should-have (if time permits)
- Live GPS tracking between checkpoints
- Market price transparency dashboard
- Photo evidence at each checkpoint

### Future scope (mention in report, don't build)
- SMS/IVR fallback for non-smartphone farmers
- Verified transaction history as microloan collateral
- Read-only government/regulator audit dashboard
- ML-based anomaly detection (vs. simple rule-based flags)

---

## 3. System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        FRONTEND LAYER                        │
│   Farmer App | Distributor Portal | Transporter App |        │
│   Factory Dashboard | Admin Dashboard | Public Verify Page   │
└───────────────────────────┬───────────────────────────────────┘
                             │ REST API (JWT auth)
┌───────────────────────────▼───────────────────────────────────┐
│                      BACKEND (Node/Django)                    │
│  Auth & RBAC │ Batch Services │ Checkpoint Services │ Disputes │
└──────────────┬──────────────────────────────┬─────────────────┘
               │                              │
   ┌───────────▼───────────┐      ┌───────────▼────────────┐
   │   OFF-CHAIN DATABASE   │      │   BLOCKCHAIN LAYER      │
   │ PostgreSQL/MongoDB     │      │ Hyperledger Fabric OR   │
   │ (full detail: photos,  │      │ Solidity + Polygon      │
   │ GPS trail, profiles)   │      │ testnet (core txns +    │
   │                        │      │ hashes only)            │
   └────────────────────────┘      └─────────────────────────┘
```

**Key design rule**: heavy data (images, GPS trails, documents) lives off-chain. Only the *hash* of that data plus core transaction fields (batch ID, quantity, timestamp, parties, status) go on-chain. This is the realistic, defensible pattern — don't try to put everything on-chain.

---

## 4. User Roles & Permissions

| Role | Can Do | Cannot Do |
|---|---|---|
| **Farmer** | Confirm input receipt, create produce batch, view live status, view payments, raise disputes | Edit any historical record |
| **Distributor** | Create/dispatch input batches | Edit records after dispatch is confirmed |
| **Transporter** | Scan checkpoints, log GPS pings | Alter batch contents/quantity |
| **Factory** | Receive & grade produce, log payment | Edit farmer's original pickup record |
| **Admin** | Approve registrations, view all data, resolve disputes | **Edit or delete any ledger transaction** — this must be enforced at the smart contract level, not just the UI, since it's the core trust claim of the whole project |

Each role maps to a distinct blockchain identity (wallet/certificate), so every write action is cryptographically tied to who performed it.

---

## 5. Core Data Models

```
User {
  id, name, phone, email, password_hash,
  role: enum[farmer, distributor, transporter, factory, admin],
  wallet_address, verified: bool, region, created_at
}

FarmerProfile {
  user_id, land_size, crop_types[], land_record_id (optional), bank_details
}

DistributorProfile {
  user_id, company_name, license_number, certified_products[]
}

TransporterProfile {
  user_id, vehicle_number, vehicle_type
}

FactoryProfile {
  user_id, factory_name, license_number, capacity
}

InputBatch {
  batch_id, distributor_id, product_name, product_type,
  certification_number, quantity, unit,
  manufacture_date, expiry_date, qr_code,
  status: enum[created, dispatched, in_transit, delivered, confirmed],
  blockchain_tx_hash, created_at
}

InputBatchAssignment {
  assignment_id, batch_id, farmer_id, quantity_assigned,
  dispatched_at, received_at, status, blockchain_tx_hash
}

ProduceBatch {
  batch_id, farmer_id, crop_type,
  quantity_declared, quality_grade_declared,
  qr_code, pickup_location {lat, lng},
  status: enum[created, picked_up, in_transit, delivered, received, disputed],
  blockchain_tx_hash, created_at
}

CheckpointScan {
  scan_id, batch_id, batch_type: enum[input, produce],
  transporter_id, checkpoint_type: enum[pickup, transit, delivery],
  gps_lat, gps_lng, timestamp, photo_url, blockchain_tx_hash
}

FactoryReceipt {
  receipt_id, produce_batch_id, factory_id,
  quantity_received, quality_grade_received,
  mismatch_flag: bool, received_at, blockchain_tx_hash
}

Payment {
  payment_id, produce_batch_id, factory_id, farmer_id,
  amount, status: enum[pending, paid], paid_at, blockchain_tx_hash
}

Dispute {
  dispute_id, batch_id, raised_by, reason,
  status: enum[open, resolved], resolution_notes,
  resolved_by, resolved_at
}

MarketPrice {
  crop_type, region, price_per_unit, date, source
}
```

---

## 6. Blockchain Layer — Smart Contract Spec

Core functions the contract (or chaincode) needs:

```
createInputBatch(batchId, distributorId, productHash, quantity, timestamp)
assignInputBatch(batchId, farmerId, timestamp)
confirmInputReceipt(batchId, timestamp)

createProduceBatch(batchId, farmerId, quantityDeclared, qualityDeclared, timestamp)
logCheckpointScan(batchId, transporterId, checkpointType, dataHash, timestamp)
recordFactoryReceipt(batchId, factoryId, quantityReceived, qualityReceived, timestamp)
flagMismatch(batchId, reason)
recordPayment(batchId, amount, timestamp)
```

Each function should emit an **event** (e.g. `BatchCreated`, `CheckpointLogged`, `PaymentRecorded`) — this is how your backend indexes chain activity into readable dashboard data without re-querying the whole chain each time.

**Two implementation paths:**
- **Hyperledger Fabric** (chaincode in Go/JS) — proper permissioned-network story, heavier setup, better for a serious/industry-facing pitch
- **Solidity on Polygon Mumbai/Amoy testnet** — much faster to build and demo, still lets you credibly claim blockchain immutability, good for a college-timeline project

If you're time-constrained, start with the Solidity/testnet path and mention Fabric as the "production-grade next step" in your report.

---

## 7. Backend REST API

```
AUTH
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me

DISTRIBUTOR
POST   /api/input-batches
POST   /api/input-batches/:id/assign
GET    /api/input-batches/:id

FARMER
POST   /api/input-batches/:id/confirm-receipt
POST   /api/produce-batches
GET    /api/produce-batches/:id/status
GET    /api/market-prices?crop=

TRANSPORTER
POST   /api/checkpoints/scan
POST   /api/checkpoints/:id/location      (live GPS ping)

FACTORY
POST   /api/produce-batches/:id/receive
POST   /api/payments

ADMIN
GET    /api/users/pending
POST   /api/users/:id/approve
GET    /api/disputes
POST   /api/disputes/:id/resolve

PUBLIC
GET    /api/verify/:batchId               (public traceability page — no auth)
```

Every write endpoint that touches a batch should call the blockchain layer *after* the DB write succeeds, store the returned `tx_hash` back on the record, and expose it in the API response — this is what lets your frontend show "✅ Verified on-chain" next to each event.

---

## 8. Frontend Screens (by role)

- **Farmer**: Dashboard → Input Shipments (live status) → My Produce Batches → Create New Batch (QR) → Payments → Disputes → Market Prices
- **Distributor**: Dashboard → Create Input Batch → Assign to Farmer → Dispatch History
- **Transporter**: Active Deliveries → Scan Checkpoint (camera/QR) → Share Live Location
- **Factory**: Incoming Shipments → Receive & Grade Batch → Trigger Payment → Supplier History
- **Admin**: Pending Approvals → All Batches (read-only) → Disputes Queue → Analytics
- **Public**: Verify Batch (enter/scan batch ID → see full timeline + blockchain proof)

---

## 9. Key User Flows (step-by-step)

**Flow A — Input batch (Distributor → Farmer)**
1. Distributor creates input batch → `createInputBatch()` on-chain
2. Distributor assigns batch to a farmer → dispatch triggered
3. Transporter scans pickup checkpoint
4. Transporter scans delivery checkpoint at farmer's location
5. Farmer confirms receipt → `confirmInputReceipt()` on-chain
6. Status visible to farmer throughout: Created → Dispatched → In Transit → Delivered → Confirmed

**Flow B — Produce batch (Farmer → Factory)**
1. Farmer creates produce batch with declared quantity/quality, gets QR code
2. Transporter scans pickup at farm
3. Live status updates as it moves toward factory
4. Factory scans on arrival, records *actual* quantity/quality received
5. System compares declared vs. received — if mismatch beyond a threshold (e.g. >5%), auto-flag as dispute
6. If no mismatch: factory logs payment → farmer sees payment status update instantly

**Flow C — Dispute resolution**
1. Farmer or factory raises a dispute referencing a batch ID
2. Admin views both parties' blockchain-logged data side by side (immutable, so no "he said/she said")
3. Admin records resolution notes — this resolution is off-chain metadata; the original conflicting records remain untouched on-chain as historical proof

---

## 10. Tech Stack

| Layer | Recommended | Lighter Alternative |
|---|---|---|
| Blockchain | Hyperledger Fabric | Solidity + Polygon testnet |
| Backend | Node.js + Express | Django |
| Database | PostgreSQL | MongoDB |
| Frontend (web) | React | — |
| Frontend (mobile) | React Native | Flutter |
| QR codes | `qrcode` npm package | — |
| Off-chain file storage | AWS S3 | IPFS |
| Hosting (demo) | Render / Vercel | AWS/GCP free tier |

---

## 11. Suggested Folder Structure

```
srot-chain/
├── backend/
│   ├── models/
│   ├── routes/
│   ├── controllers/
│   ├── middleware/         (auth, role-check)
│   ├── blockchain/         (contract ABI + web3/fabric-sdk calls)
│   └── server.js
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── farmer/
│       │   ├── distributor/
│       │   ├── transporter/
│       │   ├── factory/
│       │   └── admin/
│       ├── components/
│       └── services/api.js
└── contracts/
    ├── InputBatch.sol
    └── ProduceBatch.sol
```

---

## 12. Suggested Build Order

1. **Phase 1**: Auth + role-based dashboards (DB only, no blockchain yet)
2. **Phase 2**: Input batch & produce batch CRUD, QR generation
3. **Phase 3**: Checkpoint scanning + status tracking
4. **Phase 4**: Blockchain integration — deploy contract, wire write calls, store tx hashes
5. **Phase 5**: Dispute + payment flow, mismatch auto-flagging
6. **Phase 6**: Public verify page
7. **Phase 7 (stretch)**: Live GPS, market price dashboard, SMS fallback

Building the blockchain layer *last* (Phase 4) rather than first is deliberate — get the full app working end-to-end on a normal database first, then swap in blockchain writes for the transaction-critical events. Much easier to debug.

---

## 13. Ready-to-Use Prompt (paste into an AI coding tool)

> Build a full-stack farm-to-factory traceability web app called Srot Chain with role-based access for 5 roles: Farmer, Distributor, Transporter, Factory, and Admin. Use React for the frontend, Node.js + Express for the backend, and PostgreSQL for the database. Implement these data models: User, FarmerProfile, DistributorProfile, TransporterProfile, FactoryProfile, InputBatch, InputBatchAssignment, ProduceBatch, CheckpointScan, FactoryReceipt, Payment, and Dispute (see full schema below). Build these flows: (1) Distributor creates and dispatches an input batch to a Farmer, tracked through pickup/transit/delivery checkpoints scanned by a Transporter, confirmed by the Farmer; (2) Farmer creates a produce batch with a generated QR code, tracked the same way to a Factory, which records actual quantity/quality on receipt and auto-flags a dispute if it differs from the farmer's declared values by more than 5%; (3) Factory logs a payment once satisfied, visible instantly to the Farmer; (4) Admin approves new user registrations and resolves disputes but cannot edit any transaction record. Add a public "verify batch" page that shows a batch's full timeline given its ID, with no login required. Start with JWT-based auth and role-based route protection, then build out each role's dashboard, then add QR generation/scanning, then wire up a Solidity smart contract deployed to the Polygon Amoy testnet that logs each critical transaction (batch creation, checkpoint scan, receipt, payment) and stores the resulting transaction hash back on the corresponding database record. [Paste full data model schema from Section 5 here]

---

*Next steps: lock in Solidity/testnet vs. Hyperledger based on your timeline, and start with Phase 1.*
