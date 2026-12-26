import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSafeDataMutation } from './safety.js';

assertSafeDataMutation('database migrations');
const { db } = await import('./connection.js');

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.join(here, 'migrations', '001_init.sql'), 'utf8');
db.exec(sql);
const chainColumns = db.prepare('PRAGMA table_info(chain_records)').all();
if (!chainColumns.some((column) => column.name === 'record_json')) {
  db.exec("ALTER TABLE chain_records ADD COLUMN record_json TEXT NOT NULL DEFAULT '{}'");
}
db.close();
console.log('Srot Chain database migrations applied.');
