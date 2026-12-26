# Srot Chain Backend

REST API for Srot Chain using SQLite and a deterministic simulated Polygon Amoy chain adapter. Requires Node.js 20 or newer. No wallet is needed.

## Setup and run

1. Copy `.env.example` to `.env`.
2. Set `SROT_JWT_SECRET` to a private random value of at least 32 characters. Do not commit `.env`.
3. Install dependencies with `npm install`.
4. Create/update the schema and sample data:
   ```powershell
   npm run db:migrate
   npm run db:seed
   ```
5. Start the server with `npm run dev` or `npm start`.

The default server address is `http://localhost:4000`; check `GET /health`. Seeded demo accounts use `@srot-chain.in` addresses and the shared password `srotchain-demo`. All seeded records are demo data.

## Endpoint groups

The complete method, path, roles, request/response shapes, and error contract are in [docs/api-contract.md](./docs/api-contract.md).

- Health and authentication: `/health`, `/api/auth/*`
- Registration administration: `/api/users/*`
- Input and produce batches: `/api/input-batches/*`, `/api/produce-batches/*`
- Scans, GPS, and routes: `/api/checkpoints/*`, `/api/routes/*`
- Receipts and payments: `/api/receipts/*`, `/api/payments/*`
- Disputes and public verification: `/api/disputes/*`, `/api/verify/*`
- Chain, analytics, activity, market, and notifications: `/api/chain/*`, `/api/admin/*`, `/api/market/*`, `/api/notifications/*`

Ledger writes are append-only. There are no ledger `PUT`, `PATCH`, or `DELETE` endpoints. Ledger creation, receipt, payment, GPS ping, and checkpoint-scan requests require an `Idempotency-Key` header.
