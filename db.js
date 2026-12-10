const fs = require('node:fs');
const path = require('node:path');
const initSqlJs = require('sql.js');
const { createClient } = require('@libsql/client');

const COLUMNS = 'key, active, created_at, expires_at, hwid';
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL UNIQUE,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL,
    expires_at TEXT,
    hwid TEXT
  )
`;

function plainRow(row) {
  if (!row) return null;
  return {
    key: row.key,
    active: Number(row.active),
    created_at: row.created_at,
    expires_at: row.expires_at,
    hwid: row.hwid
  };
}

async function createTursoStore(url, authToken) {
  const client = createClient({ url, ...(authToken ? { authToken } : {}) });
  await client.execute(SCHEMA);
  await client.execute('CREATE INDEX IF NOT EXISTS idx_keys_created_at ON keys(created_at DESC)');
  return {
    mode: 'turso',
    async listKeys() {
      const result = await client.execute(`SELECT ${COLUMNS} FROM keys ORDER BY id DESC`);
      return result.rows.map(plainRow);
    },
    async getKey(key) {
      const result = await client.execute({ sql: `SELECT ${COLUMNS} FROM keys WHERE key = ?`, args: [key] });
      return plainRow(result.rows[0]);
    },
    async insertKey(key, createdAt, expiresAt) {
      await client.execute({
        sql: 'INSERT INTO keys (key, active, created_at, expires_at) VALUES (?, 1, ?, ?)',
        args: [key, createdAt, expiresAt]
      });
      return this.getKey(key);
    },
    async bindHwid(key, hwid) {
      await client.execute({ sql: 'UPDATE keys SET hwid = ? WHERE key = ? AND hwid IS NULL', args: [hwid, key] });
      return this.getKey(key);
    },
    async deactivateKey(key) {
      const result = await client.execute({ sql: 'UPDATE keys SET active = 0 WHERE key = ? AND active = 1', args: [key] });
      return Number(result.rowsAffected) > 0;
    },
    async deleteKey(key) {
      const result = await client.execute({ sql: 'DELETE FROM keys WHERE key = ?', args: [key] });
      return Number(result.rowsAffected) > 0;
    },
    async close() {
      if (typeof client.close === 'function') await client.close();
    }
  };
}

async function createLocalStore(databasePath) {
  const SQL = await initSqlJs({
    locateFile: (file) => path.join(path.dirname(require.resolve('sql.js')), file)
  });

  let db;
  if (databasePath === ':memory:') {
    db = new SQL.Database();
  } else {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    db = fs.existsSync(databasePath)
      ? new SQL.Database(new Uint8Array(fs.readFileSync(databasePath)))
      : new SQL.Database();
  }
  db.exec(`PRAGMA foreign_keys = ON; ${SCHEMA}; CREATE INDEX IF NOT EXISTS idx_keys_created_at ON keys(created_at DESC);`);

  function persist() {
    if (databasePath === ':memory:') return;
    const temporaryPath = `${databasePath}.tmp`;
    fs.writeFileSync(temporaryPath, Buffer.from(db.export()));
    fs.renameSync(temporaryPath, databasePath);
  }
  function get(sql, params = []) {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      return statement.step() ? statement.getAsObject() : null;
    } finally {
      statement.free();
    }
  }
  function all(sql, params = []) {
    const statement = db.prepare(sql);
    const rows = [];
    try {
      statement.bind(params);
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }

  const store = {
    mode: 'local-sqlite',
    async listKeys() {
      return all(`SELECT ${COLUMNS} FROM keys ORDER BY id DESC`).map(plainRow);
    },
    async getKey(key) {
      return plainRow(get(`SELECT ${COLUMNS} FROM keys WHERE key = ?`, [key]));
    },
    async insertKey(key, createdAt, expiresAt) {
      db.run('INSERT INTO keys (key, active, created_at, expires_at) VALUES (?, 1, ?, ?)', [key, createdAt, expiresAt]);
      persist();
      return this.getKey(key);
    },
    async bindHwid(key, hwid) {
      db.run('UPDATE keys SET hwid = ? WHERE key = ? AND hwid IS NULL', [hwid, key]);
      if (db.getRowsModified()) persist();
      return this.getKey(key);
    },
    async deactivateKey(key) {
      db.run('UPDATE keys SET active = 0 WHERE key = ? AND active = 1', [key]);
      const changed = db.getRowsModified();
      if (changed) persist();
      return Boolean(changed);
    },
    async deleteKey(key) {
      db.run('DELETE FROM keys WHERE key = ?', [key]);
      const changed = db.getRowsModified();
      if (changed) persist();
      return Boolean(changed);
    },
    async close() {
      db.close();
    }
  };
  if (databasePath !== ':memory:' && !fs.existsSync(databasePath)) persist();
  return store;
}

async function createDatabase(options = {}) {
  const config = typeof options === 'string' ? { databasePath: options } : options;
  const url = config.url || process.env.TURSO_DATABASE_URL || '';
  const authToken = config.authToken || process.env.TURSO_AUTH_TOKEN || '';
  const databasePath = config.databasePath || process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'keys.sqlite');
  const localLibSqlFile = url.startsWith('file:') && !authToken;
  if ((Boolean(url) !== Boolean(authToken)) && !localLibSqlFile) {
    throw new Error('Defina TURSO_DATABASE_URL e TURSO_AUTH_TOKEN juntos.');
  }
  if (url && (authToken || localLibSqlFile)) return createTursoStore(url, authToken);
  return createLocalStore(databasePath);
}

module.exports = { createDatabase };
