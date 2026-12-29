/* Three ways to reach friends, one interface:
   {id, peers(): Map(id -> their latest object), set(obj), close(), alive()}
   Every player publishes one small object; everybody sees everybody's. Nothing else is needed. */
(function () {
'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 4 }, () => CODE[Math.floor(Math.random() * CODE.length)]).join('');

/* 1. claude.ai artifact: the page's own live room */
let roomP = null;
const claudeRoom = () => roomP ||= (window.claude && window.claude.use ? Promise.race([window.claude.use('room'), sleep(20000).then(() => null)]).catch(() => null) : Promise.resolve(null));
async function claudeNet(code) {
  const root = await claudeRoom(); if (!root) throw new Error('offline');
  const r = await root.join('bsk-' + code.toLowerCase());
  let id = null, dead = false; r.onPeers(() => {}, () => { dead = true; });
  for (let i = 0; i < 50 && !id; i++) { const m = r.peers().find(p => p.sameTab); if (m) id = m.peer; else await sleep(100); }
  if (!id) { r.leave(); throw new Error('offline'); }
  return {
    id, alive: () => !dead,
    peers() { const m = new Map(); for (const p of r.peers()) if (!p.sameTab && p.kind === 'viewer' && p.presence.d) m.set(p.peer, p.presence.d); return m; },
    set(d) { r.presence({ d }).catch(() => {}); }, close() { r.leave().catch(() => {}); },
  };
}

/* 2. public website: WebRTC, star-shaped around whoever holds the room's id */
let lib = null;
const loadPeer = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
async function peerNet(code, create) {
  await loadPeer();
  const opt = window.PEER_OPTIONS || {}, hubId = 'basket-of-trouble-hk-' + code.toLowerCase(), id = 'p' + Math.random().toString(36).slice(2, 12);
  let mine = {}, all = new Map(), closed = false, peer = null, conns = new Map(), up = null, hub = false, ok = false, seen = new Map();
  const wipe = () => { try { peer && peer.destroy(); } catch {} peer = null; up = null; conns.clear(); };
  const beHub = () => new Promise(res => {
    wipe(); const p = peer = new window.Peer(hubId, opt);
    p.on('open', () => { hub = true; ok = true; res(true); });
    p.on('disconnected', () => { if (!closed && peer === p) setTimeout(() => { try { p.reconnect(); } catch {} }, 1500); });
    p.on('error', e => { if (!hub) res(false); });
    p.on('connection', c => { let q = null;
      c.on('data', m => { if (m && typeof m.i === 'string' && m.i.length < 20) { q = m.i; conns.set(q, c); all.set(q, m.d); seen.set(q, Date.now()); } });
      c.on('close', () => { if (q) { conns.delete(q); all.delete(q); } }); });
  });
  const beSpoke = () => new Promise(res => {
    wipe(); hub = false; const p = peer = new window.Peer(opt), t = setTimeout(() => res(false), 6000);
    p.on('open', () => { const c = p.connect(hubId, { reliable: false, serialization: 'json' });
      c.on('open', () => { up = c; ok = true; clearTimeout(t); res(true); });
      c.on('data', m => { if (m && m.all) { const n = new Map(Object.entries(m.all)); n.delete(id); all = n; seen.set('hub', Date.now()); } });
      c.on('close', () => { if (up === c) lost(); }); });
    p.on('error', () => { clearTimeout(t); res(false); });
  });
  // The hub left: everyone races for its id. One wins, the rest connect to the winner.
  let healing = false;
  async function lost() { if (healing || closed) return; healing = true; up = null;
    for (let i = 0; i < 8 && !closed; i++) { await sleep(200 + Math.random() * 1200); if (await beHub() || await beSpoke()) break; } healing = false; if (!hub && !up) ok = false; }
  if (!(create ? await beHub() : await beSpoke())) { wipe(); throw new Error(create ? 'offline' : 'noroom'); }
  const tm = setInterval(() => {
    if (hub) { for (const [q, t] of seen) if (q !== 'hub' && Date.now() - t > 8000) { all.delete(q); conns.delete(q); seen.delete(q); }
      const o = Object.fromEntries(all); o[id] = mine; for (const c of conns.values()) if (c.open && c.dataChannel.bufferedAmount < 60000) c.send({ all: o }); }
    else if (up && up.open) { up.send({ i: id, d: mine }); if (Date.now() - (seen.get('hub') || Date.now()) > 7000) { seen.delete('hub'); lost(); } }
  }, 66);
  return { id, alive: () => ok, canHost: () => hub, peers: () => all, set(d) { mine = d; }, close() { closed = true; clearInterval(tm); wipe(); } };
}

/* 3. tabs of one browser: used by the automatic tests (?net=local) */
async function localNet(code) {
  const ch = new BroadcastChannel('bsk-' + code), id = 'p' + Math.random().toString(36).slice(2, 12), all = new Map(), at = new Map();
  ch.onmessage = e => { const m = JSON.parse(e.data); if (m.bye) all.delete(m.i); else { all.set(m.i, m.d); at.set(m.i, Date.now()); } };
  return { id, alive: () => true, peers() { for (const [q, t] of at) if (Date.now() - t > 3000) { all.delete(q); at.delete(q); } return all; }, set(d) { ch.postMessage(JSON.stringify({ i: id, d })); }, close() { ch.postMessage(JSON.stringify({ i: id, bye: 1 })); ch.close(); } };
}

const q = new URLSearchParams(location.search).get('net');
const kind = q === 'local' ? 'local' : window.claude && window.claude.use ? 'claude' : 'peer';
window.Net = { kind, newCode, claudeRoom, open: (code, create) => (kind === 'local' ? localNet : kind === 'claude' ? claudeNet : peerNet)(code, create) };
})();
