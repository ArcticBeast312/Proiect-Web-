// Quick server test
const http = require('http');

http.get('http://localhost:3000/api/events?page=1&pageSize=3', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log('Response:', data);
    const json = JSON.parse(data);
    console.log(`\nTotal events: ${json.total}`);
    console.log(`Items returned: ${json.items.length}`);
    json.items.forEach(item => {
      console.log(`- ${item.id}: ${item.title} (${item.city})`);
    });
    process.exit(0);
  });
}).on('error', (e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
