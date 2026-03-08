// Test notifications
const http = require('http');

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: 3000,
      path,
      method,
      headers: { 'Content-Type': 'application/json' }
    };
    if (data) options.headers['Content-Length'] = Buffer.byteLength(data);
    
    const req = http.request(options, res => {
      let chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const result = Buffer.concat(chunks).toString();
        resolve({ status: res.statusCode, body: result });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function testNotifications() {
  console.log('\n=== Testing Notifications with SQLite ===\n');
  
  // Test with milo user (already exists with new password from previous test)
  console.log('1. Adding event to favorites for milo...');
  const fav = await request('POST', '/api/user/milo/favorite', { eventId: 'ev-jazz-1' });
  console.log('Favorite response:', fav.body, '\n');
  
  console.log('2. Getting notifications for milo...');
  const notifs = await request('GET', '/api/user/milo/notifications', null);
  console.log('Notifications:', notifs.body);
  const notifList = JSON.parse(notifs.body);
  console.log('✓ Found', notifList.length, 'notification(s)\n');
  
  if (notifList.length > 0) {
    console.log('3. Marking notification as read...');
    const markRead = await request('POST', '/api/user/milo/notifications/markread', { id: notifList[0].id });
    console.log('Mark read response:', markRead.body, '\n');
    
    console.log('4. Getting notifications again...');
    const notifs2 = await request('GET', '/api/user/milo/notifications', null);
    console.log('Updated notifications:', notifs2.body);
  }
  
  console.log('\n=== Notifications test complete! ===\n');
  process.exit(0);
}

setTimeout(testNotifications, 1000);
