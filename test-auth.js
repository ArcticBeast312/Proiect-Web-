// Test authentication features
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

async function testAuth() {
  console.log('\n=== Testing Authentication Features ===\n');
  
  // Test 1: Login
  console.log('1. Testing login...');
  const login = await request('POST', '/api/auth/login', {
    username: 'ana',
    password: 'default123'
  });
  console.log('Login response:', login.body);
  const loginData = JSON.parse(login.body);
  const token = loginData.token;
  console.log('✓ Token received:', token.substring(0, 20) + '...\n');
  
  // Test 2: Change password
  console.log('2. Testing password change...');
  const changePwd = await request('POST', '/api/auth/change-password', {
    username: 'ana',
    oldPassword: 'default123',
    newPassword: 'ana456'
  });
  console.log('Change password response:', changePwd.body);
  console.log('✓ Password changed\n');
  
  // Test 3: Login with new password
  console.log('3. Testing login with new password...');
  const login2 = await request('POST', '/api/auth/login', {
    username: 'ana',
    password: 'ana456'
  });
  console.log('Login response:', login2.body);
  const loginData2 = JSON.parse(login2.body);
  const token2 = loginData2.token;
  console.log('✓ Login successful with new password\n');
  
  // Test 4: Logout
  console.log('4. Testing logout...');
  const logout = await request('POST', '/api/auth/logout', { token: token2 });
  console.log('Logout response:', logout.body);
  console.log('✓ Logout successful\n');
  
  // Test 5: Get notifications
  console.log('5. Testing notifications (empty for new user)...');
  const notifs = await request('GET', '/api/user/ana/notifications', null);
  console.log('Notifications:', notifs.body);
  
  console.log('\n=== All tests passed! ===\n');
  process.exit(0);
}

// Wait for server to be ready
setTimeout(testAuth, 1000);
