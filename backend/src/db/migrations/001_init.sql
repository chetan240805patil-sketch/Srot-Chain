PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('farmer','distributor','transporter','factory','admin')),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending','approved','rejected','suspended')),
  phone TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS input_batches (
  id TEXT PRIMARY KEY,
  distributor_id TEXT NOT NULL REFERENCES users(id),
  record_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created',
  created_at TEXT NOT NULL,
  idempotency_key TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS produce_batches (
  id TEXT PRIMARY KEY,
  farmer_id TEXT NOT NULL REFERENCES users(id),
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  idempotency_key TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS batch_events (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  batch_type TEXT NOT NULL CHECK (batch_type IN ('input','produce')),
  event_type TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id),
  event_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS batch_events_lookup ON batch_events(batch_id, created_at);
CREATE TABLE IF NOT EXISTS checkpoints (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  batch_type TEXT NOT NULL CHECK (batch_type IN ('input','produce')),
  transporter_id TEXT NOT NULL REFERENCES users(id),
  checkpoint_type TEXT NOT NULL CHECK (checkpoint_type IN ('pickup','transit','delivery')),
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  idempotency_key TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS gps_pings (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  transporter_id TEXT NOT NULL REFERENCES users(id),
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  batch_type TEXT NOT NULL CHECK (batch_type IN ('input','produce')),
  actor_id TEXT NOT NULL REFERENCES users(id),
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grading_records (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL UNIQUE,
  factory_id TEXT NOT NULL REFERENCES users(id),
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  farmer_id TEXT NOT NULL REFERENCES users(id),
  factory_id TEXT NOT NULL REFERENCES users(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending','paid')),
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS disputes (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  raised_by TEXT NOT NULL REFERENCES users(id),
  against_user TEXT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS dispute_resolution_notes (
  id TEXT PRIMARY KEY,
  dispute_id TEXT NOT NULL REFERENCES disputes(id),
  admin_id TEXT NOT NULL REFERENCES users(id),
  notes TEXT NOT NULL,
  outcome TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chain_records (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  record_hash TEXT NOT NULL,
  tx_hash TEXT NOT NULL UNIQUE,
  block_number INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  network TEXT NOT NULL DEFAULT 'Polygon Amoy',
  explorer_url TEXT NOT NULL,
  simulated INTEGER NOT NULL DEFAULT 1 CHECK (simulated = 1),
  record_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS idempotency_keys (
  scope TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY(scope, idempotency_key)
);
CREATE TABLE IF NOT EXISTS auth_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  event_type TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  user_id TEXT NOT NULL REFERENCES users(id),
  notification_id TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0,1)),
  PRIMARY KEY(user_id, notification_id)
);

CREATE TRIGGER IF NOT EXISTS input_batches_immutable_update
BEFORE UPDATE ON input_batches WHEN OLD.status != 'created'
BEGIN SELECT RAISE(ABORT, 'dispatched input batches are immutable'); END;
CREATE TRIGGER IF NOT EXISTS input_batches_immutable_delete
BEFORE DELETE ON input_batches
BEGIN SELECT RAISE(ABORT, 'input batches are immutable'); END;
CREATE TRIGGER IF NOT EXISTS produce_batches_immutable_update
BEFORE UPDATE ON produce_batches
BEGIN SELECT RAISE(ABORT, 'produce batches are immutable'); END;
CREATE TRIGGER IF NOT EXISTS produce_batches_immutable_delete
BEFORE DELETE ON produce_batches
BEGIN SELECT RAISE(ABORT, 'produce batches are immutable'); END;
CREATE TRIGGER IF NOT EXISTS checkpoints_immutable_update
BEFORE UPDATE ON checkpoints
BEGIN SELECT RAISE(ABORT, 'checkpoints are immutable'); END;
CREATE TRIGGER IF NOT EXISTS checkpoints_immutable_delete
BEFORE DELETE ON checkpoints
BEGIN SELECT RAISE(ABORT, 'checkpoints are immutable'); END;
CREATE TRIGGER IF NOT EXISTS gps_pings_immutable_update
BEFORE UPDATE ON gps_pings
BEGIN SELECT RAISE(ABORT, 'GPS pings are immutable'); END;
CREATE TRIGGER IF NOT EXISTS gps_pings_immutable_delete
BEFORE DELETE ON gps_pings
BEGIN SELECT RAISE(ABORT, 'GPS pings are immutable'); END;
CREATE TRIGGER IF NOT EXISTS receipts_immutable_update
BEFORE UPDATE ON receipts
BEGIN SELECT RAISE(ABORT, 'receipts are immutable'); END;
CREATE TRIGGER IF NOT EXISTS receipts_immutable_delete
BEFORE DELETE ON receipts
BEGIN SELECT RAISE(ABORT, 'receipts are immutable'); END;
CREATE TRIGGER IF NOT EXISTS grading_immutable_update
BEFORE UPDATE ON grading_records
BEGIN SELECT RAISE(ABORT, 'grading records are immutable'); END;
CREATE TRIGGER IF NOT EXISTS grading_immutable_delete
BEFORE DELETE ON grading_records
BEGIN SELECT RAISE(ABORT, 'grading records are immutable'); END;
CREATE TRIGGER IF NOT EXISTS payments_immutable_update
BEFORE UPDATE ON payments
BEGIN SELECT RAISE(ABORT, 'payments are immutable'); END;
CREATE TRIGGER IF NOT EXISTS payments_immutable_delete
BEFORE DELETE ON payments
BEGIN SELECT RAISE(ABORT, 'payments are immutable'); END;
CREATE TRIGGER IF NOT EXISTS chain_records_immutable_update
BEFORE UPDATE ON chain_records
BEGIN SELECT RAISE(ABORT, 'chain records are immutable'); END;
CREATE TRIGGER IF NOT EXISTS chain_records_immutable_delete
BEFORE DELETE ON chain_records
BEGIN SELECT RAISE(ABORT, 'chain records are immutable'); END;
CREATE TRIGGER IF NOT EXISTS disputes_immutable_update
BEFORE UPDATE ON disputes
BEGIN SELECT RAISE(ABORT, 'disputes are immutable; use off-chain resolution notes'); END;
CREATE TRIGGER IF NOT EXISTS disputes_immutable_delete
BEFORE DELETE ON disputes
BEGIN SELECT RAISE(ABORT, 'disputes are immutable'); END;
CREATE TRIGGER IF NOT EXISTS batch_events_immutable_update
BEFORE UPDATE ON batch_events
BEGIN SELECT RAISE(ABORT, 'batch events are immutable'); END;
CREATE TRIGGER IF NOT EXISTS batch_events_immutable_delete
BEFORE DELETE ON batch_events
BEGIN SELECT RAISE(ABORT, 'batch events are immutable'); END;
CREATE TRIGGER IF NOT EXISTS resolution_notes_immutable_update
BEFORE UPDATE ON dispute_resolution_notes
BEGIN SELECT RAISE(ABORT, 'resolution notes are append-only'); END;
CREATE TRIGGER IF NOT EXISTS resolution_notes_immutable_delete
BEFORE DELETE ON dispute_resolution_notes
BEGIN SELECT RAISE(ABORT, 'resolution notes are append-only'); END;
