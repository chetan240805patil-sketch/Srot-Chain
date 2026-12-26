import { db } from '../db/connection.js';

export const chainRepo = {
  all() {
    return db.prepare('SELECT * FROM chain_records ORDER BY block_number DESC LIMIT 200').all();
  },
  failedCount() {
    return 0;
  },
};
