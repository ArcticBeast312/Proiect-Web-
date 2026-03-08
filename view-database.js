// Script pentru vizualizare structură și date baza de date SQLite
const initSqlJs = require('sql.js');
const fs = require('fs');

(async () => {
  try {
    const SQL = await initSqlJs();
    const db = new SQL.Database(fs.readFileSync('data/users.sqlite'));
    
    console.log('═══════════════════════════════════════════════════');
    console.log('        STRUCTURA BAZEI DE DATE SQLITE');
    console.log('═══════════════════════════════════════════════════\n');
    
    // Lista tabele
    const tables = db.exec('SELECT name FROM sqlite_master WHERE type="table"');
    console.log('📊 TABELE:', tables[0].values.map(r => r[0]).join(', '));
    console.log('');
    
    // Schema USERS
    console.log('───────────────────────────────────────────────────');
    console.log('📋 TABEL: users');
    console.log('───────────────────────────────────────────────────');
    const usersSchema = db.exec('PRAGMA table_info(users)');
    console.log('Coloane:');
    usersSchema[0].values.forEach(c => {
      const name = c[1];
      const type = c[2];
      const notNull = c[3] ? ' NOT NULL' : '';
      const pk = c[5] ? ' PRIMARY KEY' : '';
      console.log(`  • ${name.padEnd(15)} ${type.padEnd(10)}${notNull}${pk}`);
    });
    console.log('');
    
    // Schema NOTIFICATIONS
    console.log('───────────────────────────────────────────────────');
    console.log('📋 TABEL: notifications');
    console.log('───────────────────────────────────────────────────');
    const notifsSchema = db.exec('PRAGMA table_info(notifications)');
    console.log('Coloane:');
    notifsSchema[0].values.forEach(c => {
      const name = c[1];
      const type = c[2];
      const notNull = c[3] ? ' NOT NULL' : '';
      const pk = c[5] ? ' PRIMARY KEY' : '';
      const def = c[4] ? ` DEFAULT ${c[4]}` : '';
      console.log(`  • ${name.padEnd(15)} ${type.padEnd(10)}${notNull}${pk}${def}`);
    });
    console.log('');
    
    // Schema SESSIONS
    console.log('───────────────────────────────────────────────────');
    console.log('📋 TABEL: sessions');
    console.log('───────────────────────────────────────────────────');
    const sessSchema = db.exec('PRAGMA table_info(sessions)');
    console.log('Coloane:');
    sessSchema[0].values.forEach(c => {
      const name = c[1];
      const type = c[2];
      const notNull = c[3] ? ' NOT NULL' : '';
      const pk = c[5] ? ' PRIMARY KEY' : '';
      console.log(`  • ${name.padEnd(15)} ${type.padEnd(10)}${notNull}${pk}`);
    });
    console.log('');
    
    console.log('═══════════════════════════════════════════════════');
    console.log('              DATE DIN TABELE');
    console.log('═══════════════════════════════════════════════════\n');
    
    // Date USERS
    console.log('👥 USERS (primii 5):');
    console.log('───────────────────────────────────────────────────');
    const users = db.exec('SELECT id, username, email, city FROM users LIMIT 5');
    if (users[0]) {
      users[0].values.forEach(u => {
        console.log(`  ID: ${String(u[0]).padEnd(3)} | ${String(u[1]).padEnd(12)} | ${String(u[2]).padEnd(30)} | City: ${u[3] || 'N/A'}`);
      });
    }
    console.log('');
    
    // Date NOTIFICATIONS
    console.log('🔔 NOTIFICATIONS (ultimele 5):');
    console.log('───────────────────────────────────────────────────');
    const notifs = db.exec('SELECT id, userId, message, read FROM notifications ORDER BY id DESC LIMIT 5');
    if (notifs[0] && notifs[0].values.length > 0) {
      notifs[0].values.forEach(n => {
        const status = n[3] ? '✓ Read' : '✗ Unread';
        console.log(`  ID: ${String(n[0]).padEnd(3)} | User: ${String(n[1]).padEnd(3)} | ${status.padEnd(10)} | ${n[2]}`);
      });
    } else {
      console.log('  (no notifications)');
    }
    console.log('');
    
    // Date SESSIONS
    console.log('🔑 SESSIONS (active):');
    console.log('───────────────────────────────────────────────────');
    const sess = db.exec(`SELECT token, userId, expiry FROM sessions WHERE expiry > ${Date.now()} LIMIT 5`);
    if (sess[0] && sess[0].values.length > 0) {
      sess[0].values.forEach(s => {
        const token = s[0].substring(0, 16) + '...';
        const expires = new Date(s[2]).toLocaleString();
        console.log(`  Token: ${token.padEnd(20)} | UserID: ${String(s[1]).padEnd(3)} | Expires: ${expires}`);
      });
    } else {
      console.log('  (no active sessions)');
    }
    console.log('');
    
    // Statistici
    console.log('═══════════════════════════════════════════════════');
    console.log('              STATISTICI');
    console.log('═══════════════════════════════════════════════════');
    const countUsers = db.exec('SELECT COUNT(*) FROM users');
    const countNotifs = db.exec('SELECT COUNT(*) FROM notifications');
    const countSess = db.exec('SELECT COUNT(*) FROM sessions');
    console.log(`  Total users:         ${countUsers[0].values[0][0]}`);
    console.log(`  Total notifications: ${countNotifs[0].values[0][0]}`);
    console.log(`  Total sessions:      ${countSess[0].values[0][0]}`);
    console.log('═══════════════════════════════════════════════════\n');
    
  } catch (e) {
    console.error('Error:', e.message);
  }
})();
