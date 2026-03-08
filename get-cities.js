const sql = require('sql.js');
const fs = require('fs');

(async () => {
  const SQL = await sql({ locateFile: f => 'node_modules/sql.js/dist/' + f });
  const buf = fs.readFileSync('data/users.sqlite');
  const db = new SQL.Database(buf);
  const stmt = db.prepare('SELECT DISTINCT city FROM users WHERE city IS NOT NULL AND city != ""');
  const cities = [];
  while (stmt.step()) {
    cities.push(stmt.getAsObject().city);
  }
  stmt.free();
  console.log(JSON.stringify(cities, null, 2));
})();
