// Migration script: create SQLite (sql.js) database from users.json
// Run: node scripts/migrate-to-sqlite.js

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
function hashPassword(p){ return crypto.createHash('sha256').update(String(p)).digest('hex'); }

const ROOT = __dirname.replace(/\\scripts$/, '');
const usersJson = path.join(ROOT,'data','users.json');
const dbFile = path.join(ROOT,'data','users.sqlite');

async function main(){
  let initSqlJs;
  try { initSqlJs = require('sql.js'); } catch(e){ console.error('sql.js not installed. Run npm install.'); process.exit(1); }
  const SQL = await initSqlJs({ locateFile: f => path.join(ROOT,'node_modules','sql.js','dist',f) });
  let db;
  if(fs.existsSync(dbFile)){
    const buf = fs.readFileSync(dbFile); db = new SQL.Database(buf);
  } else { db = new SQL.Database(); }
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT UNIQUE, email TEXT UNIQUE,
    name TEXT, summary TEXT, country TEXT, city TEXT, street TEXT,
    avatarDataUrl TEXT, passwordHash TEXT
  );`);

  let users = [];
  try { users = JSON.parse(fs.readFileSync(usersJson,'utf8')) || []; } catch(e){ console.warn('Could not read users.json:', e.message); }
  const existingUsernames = new Set();
  const stmtCheck = db.prepare('SELECT username FROM users');
  while(stmtCheck.step()){ existingUsernames.add(stmtCheck.get()[0]); }
  stmtCheck.free();

  const insert = db.prepare('INSERT OR IGNORE INTO users (id, username, email, name, summary, country, city, street, avatarDataUrl, passwordHash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  users.forEach(u => {
    const passHash = u.passwordHash || hashPassword(u.password || 'default123');
    if(!existingUsernames.has(u.username)){
      insert.run([u.id, u.username, u.email, u.name||u.username, u.summary||'', u.country||'', u.city||'', u.street||'', u.avatarDataUrl||'', passHash]);
    }
  });
  insert.free();

  const data = db.export();
  fs.writeFileSync(dbFile, Buffer.from(data));
  console.log('SQLite database written to', dbFile);
  db.close();
}

main().catch(e=>{ console.error(e); process.exit(1); });