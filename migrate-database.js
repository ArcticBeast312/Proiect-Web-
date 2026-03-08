const initSqlJs = require('sql.js');
const fs = require('fs');
const crypto = require('crypto');

const SQLITE_PATH = 'data/users.sqlite';

const HASH_CONFIG = {
  algorithm: 'sha512',
  iterations: 100000,
  keyLength: 64,
  saltLength: 32
};

function hashPasswordSecure(password) {
  const salt = crypto.randomBytes(HASH_CONFIG.saltLength).toString('hex');
  const hash = crypto.pbkdf2Sync(
    password,
    salt,
    HASH_CONFIG.iterations,
    HASH_CONFIG.keyLength,
    HASH_CONFIG.algorithm
  ).toString('hex');
  
  return `${HASH_CONFIG.iterations}$${salt}$${hash}`;
}

function verifyPasswordSecure(password, storedHash) {
  if (!storedHash.includes('$')) {
    const oldHash = crypto.createHash('sha256').update(password).digest('hex');
    return oldHash === storedHash;
  }
  
  const [iterations, salt, hash] = storedHash.split('$');
  const verifyHash = crypto.pbkdf2Sync(
    password,
    salt,
    parseInt(iterations),
    HASH_CONFIG.keyLength,
    HASH_CONFIG.algorithm
  ).toString('hex');
  
  return hash === verifyHash;
}

(async () => {
  try {
    const SQL = await initSqlJs();
    let db;
    
    if (fs.existsSync(SQLITE_PATH)) {
      const buf = fs.readFileSync(SQLITE_PATH);
      db = new SQL.Database(buf);
    } else {
      console.error('Database not found');
      process.exit(1);
    }
    
    const indexes = [
      { name: 'idx_users_email', sql: 'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)' },
      { name: 'idx_users_username', sql: 'CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)' },
      { name: 'idx_notifications_userId', sql: 'CREATE INDEX IF NOT EXISTS idx_notifications_userId ON notifications(userId)' },
      { name: 'idx_sessions_userId', sql: 'CREATE INDEX IF NOT EXISTS idx_sessions_userId ON sessions(userId)' },
      { name: 'idx_sessions_expiry', sql: 'CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expiry)' }
    ];
    
    indexes.forEach(idx => db.run(idx.sql));
    
    db.run(`CREATE TABLE IF NOT EXISTS user_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      eventId TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('favorite', 'saved', 'reserved')),
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(userId, eventId, type)
    )`);
    
    db.run('CREATE INDEX IF NOT EXISTS idx_user_events_userId ON user_events(userId)');
    db.run('CREATE INDEX IF NOT EXISTS idx_user_events_type ON user_events(type)');
    
    const deleteStmt = db.prepare('DELETE FROM sessions WHERE expiry < ?');
    deleteStmt.run([Date.now()]);
    deleteStmt.free();
    
    const usersCols = db.exec('PRAGMA table_info(users)')[0].values.map(c => c[1]);
    
    if (!usersCols.includes('createdAt')) {
      db.run("ALTER TABLE users ADD COLUMN createdAt TEXT");
      db.run("UPDATE users SET createdAt = datetime('now') WHERE createdAt IS NULL");
    }
    
    if (!usersCols.includes('updatedAt')) {
      db.run("ALTER TABLE users ADD COLUMN updatedAt TEXT");
      db.run("UPDATE users SET updatedAt = datetime('now') WHERE updatedAt IS NULL");
    }
    
    const data = db.export();
    fs.writeFileSync(SQLITE_PATH, Buffer.from(data));
    
    console.log('Migration complete');
    
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
})();
