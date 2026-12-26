import fs from 'node:fs';
import path from 'node:path';
import '../config/loadEnv.js';
import Database from 'better-sqlite3';

const dbPath = process.env.SROT_DB_PATH || './data/srot-chain.db';
if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });

export const db = new Database(dbPath);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');
