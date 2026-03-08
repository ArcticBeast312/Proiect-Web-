// Frontend static server with optional API proxy to backend
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let PORT = 3001;
let BACKEND_PORT = 3000;
for(const a of process.argv){
  if(a.startsWith('--port=')){ const n = Number(a.split('=')[1]); if(!isNaN(n)) PORT = n; }
  if(a.startsWith('--backend=')){ const n = Number(a.split('=')[1]); if(!isNaN(n)) BACKEND_PORT = n; }
}

const CONTENT_TYPES = {
  '.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.js':'application/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.png':'image/png',
  '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg',
  '.gif':'image/gif',
  '.svg':'image/svg+xml',
  '.jfif':'image/jpeg'
};

function safeJoin(root, reqPath){
  let p = reqPath;
  if(!p || p === '/') p = '/index.html';
  if(p.endsWith('/')) p += 'index.html';
  // remove query and hash
  p = p.split('?')[0].split('#')[0];
  // normalize and prevent traversal
  p = path.normalize(p).replace(/^([\.\/\\])+/, '');
  return path.join(root, p);
}

function proxyApi(req, res){
  const targetOptions = {
    hostname: 'localhost',
    port: BACKEND_PORT,
    path: req.url,
    method: req.method,
    headers: req.headers
  };
  const pr = http.request(targetOptions, (r)=>{
    res.writeHead(r.statusCode || 500, r.headers);
    r.pipe(res);
  });
  pr.on('error', (err)=>{
    res.writeHead(502, {'Content-Type':'application/json'});
    res.end(JSON.stringify({ error: 'Bad gateway', detail: err.message }));
  });
  if(req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH'){
    req.pipe(pr);
  } else {
    pr.end();
  }
}

function serveStatic(req,res){
  const full = safeJoin(ROOT, req.url);
  fs.readFile(full, (err,data)=>{
    if(err){ res.writeHead(404,{'Content-Type':'text/plain'}); return res.end('Not found'); }
    const ext = path.extname(full).toLowerCase();
    const ct = CONTENT_TYPES[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': ct };
    // Disable cache for HTML/CSS/JS to ensure latest changes are visible immediately
    if(['.html','.css','.js'].includes(ext)){
      headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, proxy-revalidate';
      headers['Pragma'] = 'no-cache';
      headers['Expires'] = '0';
    }
    res.writeHead(200, headers);
    res.end(data);
  });
}

const server = http.createServer((req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method === 'OPTIONS'){ res.writeHead(204); return res.end(); }
  if(req.url.startsWith('/api/')) return proxyApi(req,res);
  serveStatic(req,res);
});

server.listen(PORT, '0.0.0.0', ()=> console.log(`[frontend] Listening on http://localhost:${PORT} (proxy -> ${BACKEND_PORT})`));

server.on('error', (err)=>{
  console.error('[frontend] server error', err);
});

process.on('uncaughtException', (err)=>{
  console.error('[frontend] uncaughtException', err);
});

process.on('unhandledRejection', (reason)=>{
  console.error('[frontend] unhandledRejection', reason);
});
