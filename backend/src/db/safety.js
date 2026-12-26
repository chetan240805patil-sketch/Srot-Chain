import '../config/loadEnv.js';

function isLocalDatabaseUrl(value) {
  const match = /^(?:file|sqlite):(.*)$/i.exec(value.trim());
  if (!match) return false;

  const databasePath = match[1].split(/[?#]/, 1)[0];
  if (!databasePath || databasePath.startsWith('\\\\')) return false;
  if (databasePath.startsWith('//')) {
    return databasePath.startsWith('///') || databasePath.toLowerCase().startsWith('//localhost/');
  }
  return true;
}

export function assertSafeDataMutation(operation) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`Refusing ${operation}: data-modifying scripts cannot run in production.`);
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl && !isLocalDatabaseUrl(databaseUrl)) {
    throw new Error(`Refusing ${operation}: DATABASE_URL must point to a local development database.`);
  }

  const databasePath = process.env.SROT_DB_PATH?.trim();
  if (databasePath?.startsWith('\\\\') || databasePath?.startsWith('//')) {
    throw new Error(`Refusing ${operation}: SROT_DB_PATH must be local.`);
  }
}
