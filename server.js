#!/usr/bin/env node
/* ============================================================
   飛彈排球 線上版 server
   - 靜態檔案伺服（index.html 等）
   - WebSocket 房間中繼：create / join / leave / data
   啟動：npm install && node server.js   （預設 port 8843）
   ============================================================ */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

let WebSocketServer;
try { ({ WebSocketServer } = require('ws')); }
catch (e) {
  console.error('缺少 ws 套件：請先在此資料夾執行 npm install');
  process.exit(1);
}

const PORT = Number(process.env.PORT) || 8843;
const ROOT = __dirname;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/* ---------- 靜態檔案 ---------- */
const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});

/* ---------- WebSocket 房間中繼 ---------- */
const wss = new WebSocketServer({ server, maxPayload: 8192 });
const rooms = new Map(); // code -> { host, guest }
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 避開 I/L/O/0/1 易混淆字元

function newCode() {
  for (let i = 0; i < 60; i++) {
    let c = '';
    for (let j = 0; j < 4; j++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
function send(ws, o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
function peerOf(ws) {
  const r = rooms.get(ws.room);
  if (!r) return null;
  return ws === r.host ? r.guest : r.host;
}
function leaveRoom(ws, notify) {
  if (!ws.room) return;
  const r = rooms.get(ws.room);
  if (r) {
    const peer = ws === r.host ? r.guest : r.host;
    rooms.delete(ws.room);
    if (peer) { peer.room = null; if (notify) send(peer, { t: 'peer-left' }); }
  }
  ws.room = null;
}

wss.on('connection', ws => {
  ws.isAlive = true;
  ws.room = null;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'create') {
      if (ws.room) leaveRoom(ws, true);
      if (rooms.size >= 300) { send(ws, { t: 'err', msg: '伺服器房間已滿，稍後再試' }); return; }
      const c = newCode();
      if (!c) { send(ws, { t: 'err', msg: '無法建立房間' }); return; }
      rooms.set(c, { host: ws, guest: null });
      ws.room = c;
      send(ws, { t: 'created', room: c });
      console.log('[room+]', c, '（目前', rooms.size, '間）');
    } else if (m.t === 'join') {
      const c = String(m.room || '').toUpperCase().trim();
      const r = rooms.get(c);
      if (!r || !r.host || r.host.readyState !== 1) { send(ws, { t: 'err', msg: '找不到房間 ' + c }); return; }
      if (r.guest) { send(ws, { t: 'err', msg: '房間 ' + c + ' 已滿' }); return; }
      if (ws.room) leaveRoom(ws, true);
      r.guest = ws;
      ws.room = c;
      send(ws, { t: 'joined', room: c });
      send(r.host, { t: 'peer-joined' });
      console.log('[join ]', c);
    } else if (m.t === 'leave') {
      leaveRoom(ws, true);
    } else if (m.t === 'data') {
      send(peerOf(ws), { t: 'data', d: m.d });
    }
  });
  ws.on('close', () => leaveRoom(ws, true));
});

/* 心跳：清掉斷線殭屍 */
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) {}
  }
}, 30000);

server.listen(PORT, () => {
  console.log('🚀 飛彈排球 線上版 server 已啟動');
  console.log('   本機開啟：  http://localhost:' + PORT);
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const i of ifs[name] || []) {
      if (i.family === 'IPv4' && !i.internal)
        console.log('   區網朋友：  http://' + i.address + ':' + PORT);
    }
  }
  console.log('   跨網際網路：cloudflared tunnel --url http://localhost:' + PORT + '（或 tailscale / 路由器 port forwarding）');
});
