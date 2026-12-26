import { db } from '../db/connection.js';

const decode = (row) =>
  row && {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.approval_status,
    phone: row.phone,
    region: row.region,
    meta: JSON.parse(row.metadata_json),
    createdAt: row.created_at,
    passwordHash: row.password_hash,
  };

export const usersRepo = {
  findByEmail(email) {
    return decode(db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email));
  },
  findById(id) {
    return decode(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
  },
  list(status) {
    const rows = status
      ? db.prepare('SELECT * FROM users WHERE approval_status = ? ORDER BY created_at').all(status)
      : db.prepare('SELECT * FROM users ORDER BY created_at');
    return rows.map(decode);
  },
  insert(user) {
    db.prepare(
      `INSERT INTO users (id,name,email,password_hash,role,approval_status,phone,region,metadata_json,created_at)
       VALUES (@id,@name,@email,@passwordHash,@role,@status,@phone,@region,@metadataJson,@createdAt)`,
    ).run({ ...user, metadataJson: JSON.stringify(user.meta || {}) });
    return this.findById(user.id);
  },
  setStatus(id, status) {
    db.prepare('UPDATE users SET approval_status = ? WHERE id = ?').run(status, id);
    return this.findById(id);
  },
};
