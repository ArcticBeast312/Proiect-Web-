// Simple launcher to start backend and frontend servers together
const { spawn } = require('child_process');

function start(name, cmd, args, color){
  const p = spawn(cmd, args, { stdio: 'pipe' });
  p.stdout.on('data', d => process.stdout.write(color + '['+name+'] ' + d.toString() + '\x1b[0m'));
  p.stderr.on('data', d => process.stderr.write('\x1b[31m['+name+' ERR] ' + d.toString() + '\x1b[0m'));
  p.on('close', code => console.log('['+name+'] exited with', code));
  return p;
}

console.log('Starting backend (server.js) and frontend (frontend/server-static.js)...');
const backend = start('backend', 'node', ['server.js'], '\x1b[36m');
const frontend = start('frontend', 'node', ['frontend/server-static.js','--port=8000','--backend=3000'], '\x1b[35m');

process.on('SIGINT', ()=>{ console.log('\nStopping...'); backend.kill('SIGINT'); frontend.kill('SIGINT'); process.exit(0); });
