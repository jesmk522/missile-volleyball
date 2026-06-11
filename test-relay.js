/* 驗證 server 房間中繼：node test-relay.js（server 需已在 8843 跑著）
   流程：A 創房 → B 加入 → 雙向 data 中繼 → B 離開 → A 收到 peer-left */
'use strict';
const WebSocket = require('ws');
const URL = 'ws://localhost:' + (process.env.PORT || 8843);
const seen = new Set();
function ok(tag) { seen.add(tag); console.log('  ✓', tag); }
function done() {
  const need = ['created', 'peer-joined', 'joined', 'relay-to-host', 'relay-to-guest', 'peer-left'];
  const missing = need.filter(t => !seen.has(t));
  if (missing.length) { console.error('FAIL，缺少：', missing.join(', ')); process.exit(1); }
  console.log('PASS：relay 全部通過');
  process.exit(0);
}

const A = new WebSocket(URL);
A.on('open', () => A.send(JSON.stringify({ t: 'create' })));
A.on('message', raw => {
  const m = JSON.parse(raw);
  if (m.t === 'created') {
    ok('created');
    const B = new WebSocket(URL);
    B.on('open', () => B.send(JSON.stringify({ t: 'join', room: m.room })));
    B.on('message', raw2 => {
      const n = JSON.parse(raw2);
      if (n.t === 'joined') {
        ok('joined');
        B.send(JSON.stringify({ t: 'data', d: { t: 'in', l: 0, r: 1, j: 0 } }));
      } else if (n.t === 'data' && n.d && n.d.t === 'snap') {
        ok('relay-to-guest');
        B.close();
      } else if (n.t === 'err') { console.error('FAIL join err:', n.msg); process.exit(1); }
    });
  } else if (m.t === 'peer-joined') {
    ok('peer-joined');
  } else if (m.t === 'data' && m.d && m.d.t === 'in') {
    ok('relay-to-host');
    A.send(JSON.stringify({ t: 'data', d: { t: 'snap', k: [1, 2] } }));
  } else if (m.t === 'peer-left') {
    ok('peer-left');
    done();
  }
});
A.on('error', e => { console.error('FAIL 連不上 server：', e.message); process.exit(1); });
setTimeout(() => { console.error('FAIL timeout，已通過：', [...seen].join(', ')); process.exit(1); }, 6000);
