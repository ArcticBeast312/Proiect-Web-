// Backend API server (only API endpoints, no static asset serving)
// Frontend static hosting handled separately by frontend/server-static.js

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// Allow port override via env PORT or --port=XXXX argument
let PORT = 3000;
if(process.env.PORT) {
  const n = Number(process.env.PORT); if(!isNaN(n)) PORT = n;
}
const argPort = process.argv.find(a=>a.startsWith('--port='));
if(argPort){
  const n = Number(argPort.split('=')[1]); if(!isNaN(n)) PORT = n;
}
const ROOT = __dirname; // workspace root
const crypto = require('crypto');
function hashPassword(p){ return crypto.createHash('sha256').update(String(p)).digest('hex'); }
// --- SQLite (sql.js) setup for direct queries ---
let SQL = null; let db = null; let dbReadyPromise = null; const SQLITE_PATH = path.join(ROOT,'data','users.sqlite');
function initSqlite(){
  if(dbReadyPromise) return dbReadyPromise;
  dbReadyPromise = (async ()=>{
    try {
      SQL = require('sql.js');
      const wasmPath = path.join(ROOT,'node_modules','sql.js','dist');
      const init = await SQL({ locateFile: f => path.join(wasmPath, f) });
      if(fs.existsSync(SQLITE_PATH)){
        const buf = fs.readFileSync(SQLITE_PATH); db = new init.Database(buf);
      } else { db = new init.Database(); }
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, username TEXT UNIQUE, email TEXT UNIQUE,
        name TEXT, summary TEXT, country TEXT, city TEXT, street TEXT,
        avatarDataUrl TEXT, passwordHash TEXT
      );`);
      db.run(`CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT, userId INTEGER, timestamp TEXT,
        message TEXT, eventId TEXT, read INTEGER DEFAULT 0,
        FOREIGN KEY(userId) REFERENCES users(id)
      );`);
      db.run(`CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, userId INTEGER, expiry INTEGER,
        FOREIGN KEY(userId) REFERENCES users(id)
      );`);
      try {
        const rawUsers = loadUsers();
        const existing = new Set();
        const stmt = db.prepare('SELECT username FROM users');
        while(stmt.step()) existing.add(stmt.get()[0]);
        stmt.free();
        const ins = db.prepare('INSERT OR IGNORE INTO users (id, username, email, name, summary, country, city, street, avatarDataUrl, passwordHash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        rawUsers.forEach(u=>{
          if(!existing.has(u.username)) ins.run([u.id, u.username, u.email, u.name||u.username, u.summary||'', u.country||'', u.city||'', u.street||'', u.avatarDataUrl||'', u.passwordHash || hashPassword(u.password||'default123')]);
        });
        ins.free();
        persistSqlite();
      } catch(e){}
    } catch(e){ console.warn('[sqlite] init failed', e.message); }
  })();
  return dbReadyPromise;
}
function persistSqlite(){ if(db){ const data = db.export(); fs.writeFileSync(SQLITE_PATH, Buffer.from(data)); } }
async function ensureDb(){ await initSqlite(); }
function mapUserRow(r){ return { id:r.id, username:r.username, email:r.email, name:r.name, summary:r.summary, country:r.country, city:r.city, street:r.street, avatarDataUrl:r.avatarDataUrl, passwordHash:r.passwordHash }; }
function sqlGetUserByUsername(username){ if(!db) return null; const stmt = db.prepare('SELECT * FROM users WHERE username = ? LIMIT 1'); stmt.bind([username]); let row=null; if(stmt.step()) row = mapUserRow(stmt.getAsObject()); stmt.free(); return row; }
function sqlGetUserByEmail(email){ if(!db) return null; const stmt = db.prepare('SELECT * FROM users WHERE email = ? LIMIT 1'); stmt.bind([email]); let row=null; if(stmt.step()) row = mapUserRow(stmt.getAsObject()); stmt.free(); return row; }
function sqlGetUserById(id){ if(!db) return null; const stmt = db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1'); stmt.bind([id]); let row=null; if(stmt.step()) row = mapUserRow(stmt.getAsObject()); stmt.free(); return row; }
function sqlListUsers(){ if(!db) return []; const stmt = db.prepare('SELECT id, username, email, city FROM users ORDER BY id'); let out=[]; while(stmt.step()) out.push(stmt.getAsObject()); stmt.free(); return out; }
function sqlInsertUser(u){ if(!db) return null; const stmt = db.prepare('INSERT INTO users (username,email,name,summary,country,city,street,avatarDataUrl,passwordHash) VALUES (?,?,?,?,?,?,?,?,?)'); stmt.run([u.username,u.email,u.name||u.username,'',u.country||'',u.city||'',u.street||'',u.avatarDataUrl||'',u.passwordHash]); stmt.free(); const id = db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0]; persistSqlite(); return sqlGetUserById(id); }
function sqlUpdateUserProfile(username, changes){ if(!db) return null; const existing = sqlGetUserByUsername(username); if(!existing) return null; const merged = Object.assign({}, existing, changes); const stmt = db.prepare('UPDATE users SET name=?, summary=?, country=?, city=?, street=?, avatarDataUrl=? WHERE username=?'); stmt.run([merged.name||'', merged.summary||'', merged.country||'', merged.city||'', merged.street||'', merged.avatarDataUrl||'', username]); stmt.free(); persistSqlite(); return sqlGetUserByUsername(username); }
function sqlChangePassword(username, newHash){ if(!db) return false; const stmt = db.prepare('UPDATE users SET passwordHash=? WHERE username=?'); stmt.run([newHash, username]); stmt.free(); persistSqlite(); return true; }
function sqlAddNotification(userId, message, eventId){ if(!db) return; const stmt = db.prepare('INSERT INTO notifications (userId, timestamp, message, eventId, read) VALUES (?, ?, ?, ?, 0)'); stmt.run([userId, new Date().toISOString(), message, eventId||'']); stmt.free(); persistSqlite(); }
function sqlGetNotifications(userId){ if(!db) return []; const stmt = db.prepare('SELECT * FROM notifications WHERE userId=? ORDER BY timestamp DESC'); stmt.bind([userId]); let out=[]; while(stmt.step()){ const r=stmt.getAsObject(); out.push({id:r.id,timestamp:r.timestamp,message:r.message,eventId:r.eventId,read:!!r.read}); } stmt.free(); return out; }
function sqlMarkNotifRead(notifId){ if(!db) return; const stmt = db.prepare('UPDATE notifications SET read=1 WHERE id=?'); stmt.run([notifId]); stmt.free(); persistSqlite(); }
function sqlCreateSession(userId){ if(!db) return null; const token = crypto.randomBytes(32).toString('hex'); const expiry = Date.now() + 7*24*60*60*1000; const stmt = db.prepare('INSERT INTO sessions (token, userId, expiry) VALUES (?, ?, ?)'); stmt.run([token, userId, expiry]); stmt.free(); persistSqlite(); return token; }
function sqlGetSession(token){ if(!db) return null; const stmt = db.prepare('SELECT * FROM sessions WHERE token=? AND expiry>? LIMIT 1'); stmt.bind([token, Date.now()]); let row=null; if(stmt.step()) row = stmt.getAsObject(); stmt.free(); return row; }
function sqlDeleteSession(token){ if(!db) return; const stmt = db.prepare('DELETE FROM sessions WHERE token=?'); stmt.run([token]); stmt.free(); persistSqlite(); }

// --- Simple file-based user "database" (users.json) ---
const USERS_DB_PATH = path.join(ROOT, 'data', 'users.json');
function loadUsers(){
  try { if(fs.existsSync(USERS_DB_PATH)) return JSON.parse(fs.readFileSync(USERS_DB_PATH,'utf8')) || []; } catch(e){ console.warn('[users] load error', e.message); }
  return [];
}
function saveUsers(list){
  try { fs.writeFileSync(USERS_DB_PATH, JSON.stringify(list, null, 2), 'utf8'); } catch(e){ console.warn('[users] save error', e.message); }
}
let users = loadUsers(); // JSON bootstrap only; primary data will live in SQLite
users.forEach(u=>{ if(!u.passwordHash){ const raw = u.password || 'default123'; u.passwordHash = hashPassword(raw); delete u.password; } });
saveUsers(users);
function seedUsersIfEmpty(){
  if(users.length > 0) return;
  const demo = [
    { id: 1, username: 'milo', email: 'milo.james@example.com', name: 'Milo James', summary: 'Music & events enthusiast', country: 'Romania', city: 'Timisoara', street: 'Strada Mare 12', avatarDataUrl: 'https://randomuser.me/api/portraits/men/75.jpg', passwordHash: hashPassword('milo123') },
    { id: 2, username: 'ana', email: 'ana.popescu@example.com', name: 'Ana Popescu', summary: 'Volunteer & arts lover', country: 'Romania', city: 'Cluj-Napoca', street: 'Eroilor 5', avatarDataUrl: 'https://randomuser.me/api/portraits/women/65.jpg', passwordHash: hashPassword('ana123') },
    { id: 3, username: 'ion', email: 'ion.ionescu@example.com', name: 'Ion Ionescu', summary: 'Sports and tech', country: 'Romania', city: 'București', street: 'Unirii 10', avatarDataUrl: 'https://randomuser.me/api/portraits/men/44.jpg', passwordHash: hashPassword('ion123') },
    { id: 4, username: 'maria', email: 'maria.stoica@example.com', name: 'Maria Stoica', summary: 'Food & community', country: 'Romania', city: 'Iași', street: 'Copou 3', avatarDataUrl: 'https://randomuser.me/api/portraits/women/12.jpg', passwordHash: hashPassword('maria123') },
    { id: 5, username: 'alex', email: 'alex.georgescu@example.com', name: 'Alex Georgescu', summary: 'Design & workshops', country: 'Romania', city: 'Brașov', street: 'Republicii 21', avatarDataUrl: 'https://randomuser.me/api/portraits/men/32.jpg', passwordHash: hashPassword('alex123') }
  ];
  users = demo;
  saveUsers(users);
  console.log('[users] Seeded 5 demo users');
}
seedUsersIfEmpty();

function findUserByUsername(u){ return sqlGetUserByUsername(String(u).toLowerCase()) || users.find(x => x.username.toLowerCase() === String(u).toLowerCase()); }
function findUserById(id){ return sqlGetUserById(Number(id)) || users.find(x => x.id === Number(id)); }
function ensureUserRecord(username){
  const existing = findUserByUsername(username);
  if(existing) return existing;
  // create in sqlite
  const rec = sqlInsertUser({ username, email: `${username}@example.com`, name: username, country: '', city: '', street: '', avatarDataUrl: '', passwordHash: hashPassword('default123') });
  return rec;
}

// Try to locate events.json from the .NET backend or local copy
function findEventsJson() {
  const candidates = [
    path.join(ROOT, 'backend', 'EventsApi', 'events.json'),
    path.join(ROOT, 'events.json'),
    path.join(ROOT, 'backend', 'EventsApi', 'bin', 'Debug', 'net8.0', 'events.json')
  ];
  for (const p of candidates) {
    try { if (fs.existsSync(p)) return p; } catch {}
  }
  return null;
}

const eventsJsonPath = findEventsJson();
let events = [];
try {
  if (eventsJsonPath) {
    let txt = fs.readFileSync(eventsJsonPath, 'utf8');
    // strip UTF-8 BOM if present
    if (txt.charCodeAt(0) === 0xFEFF) txt = txt.slice(1);
    events = JSON.parse(txt);
  } else {
    console.warn('[server] events.json not found; /api/events will return empty list.');
  }
} catch (e) {
  console.warn('[server] Failed to read/parse events.json:', e.message);
}

// Simple persistent user store
const userStorePath = path.join(ROOT, 'userstore.json');
let store = { users: {} };
try {
  if (fs.existsSync(userStorePath)) {
    store = JSON.parse(fs.readFileSync(userStorePath, 'utf8')) || { users: {} };
  }
} catch {}
function persistStore() {
  try { fs.writeFileSync(userStorePath, JSON.stringify(store, null, 2), 'utf8'); } catch {}
}
function ensureUser(user) {
  if (!user) user = 'demo';
  if (!store.users[user]) store.users[user] = {
    favorites: [], saved: [], reserved: [], notifications: [],
    password: '', notificationsEnabled: true,
    profile: { name: 'Milo James', email: 'milo.james@example.com', summary: '', country: '', city: '', street: '', avatarDataUrl: 'https://randomuser.me/api/portraits/men/75.jpg' }
  };
  return store.users[user];
}

function sendJson(res, obj, status = 200) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); }
    });
  });
}

function dateOnly(str) {
  // Expect yyyy-MM-dd
  try { return new Date(str + 'T00:00:00Z'); } catch { return new Date(NaN); }
}

function removeDiacritics(text) {
  if (!text) return '';
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').normalize('NFC');
}

async function handleApi(req, res, pathname, query) {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    });
    return res.end();
  }

  // /api/events list with filters
  if (pathname === '/api/events' && req.method === 'GET') {
    let list = events.slice();
    const { page = '1', pageSize = '6', category = '', dateFilter = '', sort = '', q = '', loc = '', prioritizeCity = '' } = query;
    if (category) list = list.filter(e => (e.category || '').toLowerCase() === String(category).toLowerCase());
    if (q) {
      const ql = String(q).toLowerCase();
      list = list.filter(e => (e.title || '').toLowerCase().includes(ql));
    }
    if (loc) {
      const ll = String(loc).toLowerCase();
      list = list.filter(e => (e.city || '').toLowerCase().includes(ll) || (e.venue || '').toLowerCase().includes(ll));
    }
    if (dateFilter) {
      const now = new Date();
      const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      if (dateFilter === 'today') {
        list = list.filter(e => dateOnly(e.date).getTime() === today.getTime());
      } else if (dateFilter === '7days' || dateFilter === 'next7') {
        list = list.filter(e => {
          const d = dateOnly(e.date);
          const diff = (d - today) / (1000 * 60 * 60 * 24);
          return diff >= 0 && diff <= 7;
        });
      } else if (dateFilter === 'next30') {
        list = list.filter(e => {
          const d = dateOnly(e.date);
          const diff = (d - today) / (1000 * 60 * 60 * 24);
          return diff >= 0 && diff <= 30;
        });
      } else if (dateFilter === 'this_month') {
        list = list.filter(e => {
          const d = dateOnly(e.date);
          return d.getUTCMonth() === now.getUTCMonth() && d.getUTCFullYear() === now.getUTCFullYear();
        });
      }
    }
    if (sort) {
      if (sort === 'date-asc') list.sort((a, b) => dateOnly(a.date) - dateOnly(b.date));
      else if (sort === 'date-desc') list.sort((a, b) => dateOnly(b.date) - dateOnly(a.date));
      else if (sort === 'title-asc') list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      else if (sort === 'title-desc') list.sort((a, b) => (b.title || '').localeCompare(a.title || ''));
      else if (sort === 'city-asc') list.sort((a, b) => (a.city || '').localeCompare(b.city || ''));
      else if (sort === 'category-asc') list.sort((a, b) => (a.category || '').localeCompare(b.category || ''));
    }
    // prioritizeCity: bring that city first, each subset ordered by date asc by default
    if (prioritizeCity) {
      const pc = String(prioritizeCity).toLowerCase();
      const primary = list.filter(e => String(e.city).toLowerCase() === pc).sort((a,b)=> dateOnly(a.date) - dateOnly(b.date));
      const others = list.filter(e => String(e.city).toLowerCase() !== pc).sort((a,b)=> dateOnly(a.date) - dateOnly(b.date));
      list = primary.concat(others);
    }
    const p = Math.max(1, parseInt(page, 10) || 1);
    const ps = Math.max(1, parseInt(pageSize, 10) || 6);
    const items = list.slice((p - 1) * ps, (p - 1) * ps + ps);
    return sendJson(res, { total: list.length, page: p, pageSize: ps, items });
  }

  // /api/events/cities suggestions - include all Romanian county capitals
  if (pathname === '/api/events/cities' && req.method === 'GET') {
    const q = String(query.q || '').trim();
    
    // All Romanian county capitals (reședințe de județ)
    const romanianCountyCapitals = [
      'Alba Iulia', 'Arad', 'Pitești', 'București', 'Bacău', 'Oradea', 'Bistrița',
      'Botoșani', 'Brașov', 'Brăila', 'Buzău', 'Călărași', 'Cluj-Napoca', 'Constanța',
      'Sfântu Gheorghe', 'Târgoviște', 'Craiova', 'Galați', 'Giurgiu', 'Târgu Jiu',
      'Miercurea Ciuc', 'Deva', 'Slobozia', 'Iași', 'Baia Mare', 'Drobeta-Turnu Severin',
      'Târgu Mureș', 'Piatra Neamț', 'Slatina', 'Ploiești', 'Zalău', 'Satu Mare',
      'Sibiu', 'Suceava', 'Alexandria', 'Timișoara', 'Tulcea', 'Vaslui', 'Râmnicu Vâlcea',
      'Focșani', 'Timisoara'
    ];
    
    const citiesMap = new Map();
    
    // Add all Romanian county capitals with zero count (they'll always appear in suggestions)
    for (const city of romanianCountyCapitals) {
      const k = city.toLowerCase();
      citiesMap.set(k, { name: city, count: 0 });
    }
    
    // Add cities from events and update counts
    for (const e of events) {
      const c = String((e.city || '').trim());
      if (!c) continue;
      const k = c.toLowerCase();
      if (citiesMap.has(k)) {
        citiesMap.get(k).count++;
      } else {
        citiesMap.set(k, { name: c, count: 1 });
      }
    }
    
    let list = Array.from(citiesMap.values()).sort((a, b) => {
      // Sort by count (descending), then alphabetically
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
    
    // Filter by query with partial match support
    if (q) {
      const qn = removeDiacritics(q).toLowerCase();
      list = list.filter(c => removeDiacritics(c.name).toLowerCase().includes(qn));
    }
    
    const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
    const pageSize = Math.max(1, parseInt(query.pageSize || '20', 10) || 20);
    const items = list.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);
    return sendJson(res, { total: list.length, page, pageSize, items });
  }

  // /api/events/suggestions - for event title search (separate from cities)
  if (pathname === '/api/events/suggestions' && req.method === 'GET') {
    const q = String(query.q || '').trim();
    if (!q || q.length < 1) {
      return sendJson(res, { total: 0, items: [] });
    }
    
    const ql = q.toLowerCase();
    const matches = events
      .filter(e => (e.title || '').toLowerCase().includes(ql))
      .slice(0, 6)
      .map(e => ({ id: e.id, title: e.title, category: e.category, city: e.city }));
    
    return sendJson(res, { total: matches.length, items: matches });
  }

  // /api/events/categories - distinct category list
  if (pathname === '/api/events/categories' && req.method === 'GET') {
    const cats = Array.from(new Set(events.map(e => e.category).filter(Boolean))).sort((a,b)=> a.localeCompare(b));
    return sendJson(res, cats);
  }

  // Users list summary
  if (pathname === '/api/users' && req.method === 'GET') {
    await ensureDb();
    const list = sqlListUsers();
    return sendJson(res, list);
  }
  // Seed endpoint (idempotent) - seeds JSON then syncs into SQLite on next init
  if (pathname === '/api/users/seed' && req.method === 'POST') {
    seedUsersIfEmpty();
    return sendJson(res, { count: users.length });
  }
  // User profile by username (legacy pattern used by header.js) - GET & POST
  const profileUserMatch = pathname.match(/^\/api\/user\/profile\/([^/]+)$/);
  if(profileUserMatch){
    const uname = decodeURIComponent(profileUserMatch[1]);
    await ensureDb();
    if(req.method === 'GET'){ const u = sqlGetUserByUsername(uname) || ensureUserRecord(uname); return sendJson(res, { profile: u }); }
    if(req.method === 'POST'){ const body = await parseBody(req); const u = sqlUpdateUserProfile(uname, body) || ensureUserRecord(uname); return sendJson(res, { profile: u }); }
  }
  // Unified pattern /api/user/:username/profile
  const legacyProfileMatch = pathname.match(/^\/api\/user\/([^/]+)\/profile$/);
  if(legacyProfileMatch){
    const uname = decodeURIComponent(legacyProfileMatch[1]);
    await ensureDb();
    if(req.method === 'GET'){ const u = sqlGetUserByUsername(uname) || ensureUserRecord(uname); return sendJson(res, u); }
    if(req.method === 'POST'){ const body = await parseBody(req); const u = sqlUpdateUserProfile(uname, body) || ensureUserRecord(uname); return sendJson(res, u); }
  }
  // Profile by id /api/users/:id/profile
  const profileIdMatch = pathname.match(/^\/api\/users\/(\d+)\/profile$/);
  if(profileIdMatch){
    const id = Number(profileIdMatch[1]);
    await ensureDb();
    if(req.method === 'GET'){ const u = sqlGetUserById(id); if(!u) return sendJson(res,{error:'Not Found'},404); return sendJson(res,u); }
    if(req.method === 'POST'){ const body = await parseBody(req); let u = sqlGetUserById(id); if(!u) return sendJson(res,{error:'Not Found'},404); u = sqlUpdateUserProfile(u.username, body); return sendJson(res,u); }
  }

  // Signup endpoint
  if (pathname === '/api/auth/signup' && req.method === 'POST') {
    const body = await parseBody(req);
    const { username='', email='', password='', name='', country='', city='', summary='' } = body || {};
    const uname = String(username).trim().toLowerCase();
    const mail = String(email).trim().toLowerCase();
    if(!uname || !mail || !password) return sendJson(res,{ error: 'username, email, password required' },400);
    await ensureDb();
    if(sqlGetUserByUsername(uname)) return sendJson(res,{ error: 'username taken' },409);
    if(sqlGetUserByEmail(mail)) return sendJson(res,{ error: 'email taken' },409);
    const newUser = sqlInsertUser({ username: uname, email: mail, name: name || uname, country, city, avatarDataUrl: '', passwordHash: hashPassword(password) });
    return sendJson(res,{ ok:true, user:{ id: newUser.id, username: newUser.username, email: newUser.email } },201);
  }
  // Login endpoint
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await parseBody(req);
    let { username='', email='', password='' } = body || {};
    username = String(username||'').trim().toLowerCase();
    email = String(email||'').trim().toLowerCase();
    if(!password || (!username && !email)) return sendJson(res,{ error:'credentials required' },400);
    await ensureDb();
    let user = null;
    if(username) user = sqlGetUserByUsername(username);
    if(!user && email) user = sqlGetUserByEmail(email);
    if(!user) return sendJson(res,{ error:'not found' },404);
    const incoming = hashPassword(password);
    if(user.passwordHash !== incoming) return sendJson(res,{ error:'invalid password' },401);
    const token = sqlCreateSession(user.id);
    return sendJson(res,{ ok:true, user:{ id:user.id, username:user.username, email:user.email }, token });
  }
  // Change password endpoint
  if (pathname === '/api/auth/change-password' && req.method === 'POST') {
    const body = await parseBody(req);
    const { username='', oldPassword='', newPassword='' } = body || {};
    if(!username || !oldPassword || !newPassword) return sendJson(res,{ error:'username, oldPassword, newPassword required' },400);
    await ensureDb();
    const user = sqlGetUserByUsername(username.trim().toLowerCase());
    if(!user) return sendJson(res,{ error:'user not found' },404);
    if(user.passwordHash !== hashPassword(oldPassword)) return sendJson(res,{ error:'invalid old password' },401);
    sqlChangePassword(username.trim().toLowerCase(), hashPassword(newPassword));
    return sendJson(res,{ ok:true, message:'password changed' });
  }
  // Logout endpoint
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const body = await parseBody(req);
    const { token='' } = body || {};
    if(!token) return sendJson(res,{ error:'token required' },400);
    await ensureDb();
    sqlDeleteSession(token);
    return sendJson(res,{ ok:true, message:'logged out' });
  }

  // Users and notifications
  const userMatch = pathname.match(/^\/api\/user\/([^/]+)(.*)$/);
  if (userMatch) {
    const user = decodeURIComponent(userMatch[1]);
    const rest = userMatch[2] || '';
    await ensureDb();
    const userRec = sqlGetUserByUsername(user);
    if(!userRec && rest !== '') return sendJson(res,{ error:'user not found' },404);
    const rec = ensureUser(user); // fallback for notificationsEnabled
    if (rest === '' && req.method === 'GET') {
      return sendJson(res, { notificationsEnabled: rec.notificationsEnabled, profile: userRec || rec.profile });
    }
    if (rest === '/profile' && req.method === 'GET') return sendJson(res, userRec || rec.profile);
    if (rest === '/profile' && req.method === 'POST') {
      const body = await parseBody(req);
      if(userRec) {
        const updated = sqlUpdateUserProfile(user, body || {});
        return sendJson(res, updated);
      }
      store.users[user].profile = Object.assign({}, rec.profile, body || {});
      persistStore();
      return sendJson(res, store.users[user].profile);
    }
    if (rest === '/notifications' && req.method === 'GET') {
      if(userRec) {
        const list = rec.notificationsEnabled ? sqlGetNotifications(userRec.id) : [];
        return sendJson(res, list);
      }
      const list = (rec.notificationsEnabled ? rec.notifications.slice().sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)) : []);
      return sendJson(res, list);
    }
    if (rest === '/notifications/markread' && req.method === 'POST') {
      const body = await parseBody(req);
      const id = body.id;
      if(userRec) {
        sqlMarkNotifRead(id);
        return sendJson(res, { ok: true });
      }
      const n = rec.notifications.find(n => n.id === id);
      if (n) n.read = true;
      persistStore();
      return sendJson(res, { ok: true });
    }
    if (rest === '/favorite' && req.method === 'POST') {
      const body = await parseBody(req);
      const id = body.eventId;
      const idx = rec.favorites.indexOf(id);
      const ev = events.find(e => e.id === id);
      if (idx >= 0) {
        rec.favorites.splice(idx, 1);
        if(userRec) sqlAddNotification(userRec.id, `Removed from favorites: ${ev?.title || id}`, id);
        else rec.notifications.push({ id: String(Date.now()), timestamp: new Date().toISOString(), message: `Removed from favorites: ${ev?.title || id}`, eventId: id, read: false });
      } else {
        rec.favorites.push(id);
        if(userRec) sqlAddNotification(userRec.id, `Added to favorites: ${ev?.title || id}`, id);
        else rec.notifications.push({ id: String(Date.now()), timestamp: new Date().toISOString(), message: `Added to favorites: ${ev?.title || id}`, eventId: id, read: false });
      }
      persistStore();
      return sendJson(res, { favorites: rec.favorites });
    }
    if (rest === '/save' && req.method === 'POST') {
      const body = await parseBody(req);
      const id = body.eventId;
      const idx = rec.saved.indexOf(id);
      const ev = events.find(e => e.id === id);
      if (idx >= 0) {
        rec.saved.splice(idx, 1);
        if(userRec) sqlAddNotification(userRec.id, `Removed from saved: ${ev?.title || id}`, id);
        else rec.notifications.push({ id: String(Date.now()), timestamp: new Date().toISOString(), message: `Removed from saved: ${ev?.title || id}`, eventId: id, read: false });
      } else {
        rec.saved.push(id);
        if(userRec) sqlAddNotification(userRec.id, `Saved event: ${ev?.title || id}`, id);
        else rec.notifications.push({ id: String(Date.now()), timestamp: new Date().toISOString(), message: `Saved event: ${ev?.title || id}`, eventId: id, read: false });
      }
      persistStore();
      return sendJson(res, { saved: rec.saved });
    }
    if (rest === '/reserve' && req.method === 'POST') {
      const body = await parseBody(req);
      const id = body.eventId;
      if (!rec.reserved.includes(id)) {
        rec.reserved.push(id);
        const ev = events.find(e => e.id === id);
        if(userRec) sqlAddNotification(userRec.id, `Reserved a ticket for ${ev?.title || id}`, id);
        else rec.notifications.push({ id: String(Date.now()), timestamp: new Date().toISOString(), message: `Reserved a ticket for ${ev?.title || id}` , eventId: id, read: false });
      }
      persistStore();
      return sendJson(res, { reserved: rec.reserved });
    }
  }

  // Contact endpoint: accept message and log to file
  if (pathname === '/api/contact' && req.method === 'POST') {
    const body = await parseBody(req);
    try {
      const log = path.join(ROOT, 'outgoing_emails.log');
      const entry = `[${new Date().toISOString()}] TO:${process.env.CONTACT_OWNER_EMAIL || 'owner@citybeat.local'} SUBJECT:Contact` +
        ` FROM:${body.email || ''} NATURE:${body.nature || ''}\n${body.message || ''}\n\n`;
      fs.appendFileSync(log, entry);
      return sendJson(res, { success: true, message: 'Logged (SMTP disabled).' });
    } catch (e) {
      return sendJson(res, { success: false, error: e.message }, 500);
    }
  }

  // Not found
  sendJson(res, { error: 'Not Found' }, 404);
}

// No static file service here; only API. Frontend must call /api/* via proxy.
function sendNotFoundHtml(res){
  res.writeHead(404,{ 'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
  res.end('Not Found');
}

const server = http.createServer(async (req, res) => {
  try {
    const parsed = url.parse(req.url, true);
    const pathname = parsed.pathname || '/';

    if (pathname === '/health') {
      return sendJson(res,{ status:'ok', time: Date.now() });
    }
    if (pathname.startsWith('/api/')) {
      return handleApi(req, res, pathname, parsed.query || {});
    }
    // Any non /api path returns 404 (handled by frontend server)
    return sendNotFoundHtml(res);
  } catch (e) {
    try { sendJson(res, { error: e.message || 'Server error' }, 500); } catch {}
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] Listening on http://localhost:${PORT}`);
});
