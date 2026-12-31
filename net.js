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
function loadPeer() {
  if (window.Peer) return Promise.resolve();
  return lib ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'vendor/peerjs.min.js';
    const timer = setTimeout(() => s.onerror(), 6000);
    s.onload = () => { clearTimeout(timer); ok(); };
    s.onerror = () => {
      clearTimeout(timer);
      s.onload = s.onerror = null;
      s.remove();
      lib = null;
      no(new Error('offline'));
    };
    document.head.append(s);
  });
}
async function peerNet(code, create) {
  await loadPeer();
  const opt = window.PEER_OPTIONS || {}, hubId = 'basket-of-trouble-hk-' + code.toLowerCase(), id = 'p' + Math.random().toString(36).slice(2, 12);
  const conns = new Map(), seen = new Map();
  let mine = {}, all = new Map(), closed = false, peer = null, up = null, hub = false;
  let healing = false, failed = false, lastPacket = 0, cancel = null;
  function wipe() {
    const old = peer;
    peer = up = null;
    hub = false;
    cancel?.();
    conns.clear();
    seen.clear();
    // A former guest must never rebroadcast its cached host as a live player.
    all.clear();
    try { old?.destroy(); } catch {}
  }
  function accept(p, c) {
    let q;
    c.on('data', m => {
      if (peer !== p || typeof m?.i !== 'string' || m.i.length >= 20 || m.i === id) return;
      if (!q) {
        q = m.i;
        const old = conns.get(q);
        conns.set(q, c);
        if (old && old !== c) old.close();
      }
      if (m.i !== q || conns.get(q) !== c) return;
      all.set(q, m.d);
      seen.set(q, Date.now());
    });
    const remove = () => {
      if (conns.get(q) !== c) return;
      conns.delete(q); all.delete(q); seen.delete(q);
    };
    c.on('close', remove);
    c.on('error', remove);
  }
  // Both claiming a room and connecting to it need a deadline. Ignore callbacks
  // from previous attempts, including close events emitted by destroy().
  function connect(asHub) {
    wipe();
    if (closed) return Promise.resolve('closed');
    return new Promise(resolve => {
      let p, ready = false;
      const timer = setTimeout(() => finish('offline'), 6000);
      function finish(error) {
        if (cancel !== abort) return;
        cancel = null;
        clearTimeout(timer);
        ready = !error;
        if (error) wipe();
        resolve(error);
      }
      const abort = cancel = () => finish('closed');
      try { p = peer = asHub ? new window.Peer(hubId, opt) : new window.Peer(opt); }
      catch { finish('offline'); return; }
      p.on('error', e => {
        if (peer !== p || ready) return;
        finish(e.type === 'peer-unavailable' ? 'noroom' : 'offline');
      });
      p.on('close', () => {
        if (peer !== p) return;
        if (ready) lost(); else finish('offline');
      });
      if (asHub) {
        p.on('connection', c => { if (peer === p) accept(p, c); });
        p.on('disconnected', () => {
          // Signalling loss alone leaves existing WebRTC channels usable.
          setTimeout(() => {
            if (peer === p && p.disconnected && !p.destroyed) {
              try { p.reconnect(); } catch {}
            }
          }, 1500);
        });
      }
      p.on('open', () => {
        if (peer !== p || ready) return;
        if (asHub) { hub = true; finish(); return; }
        let c;
        try { c = p.connect(hubId, { reliable: false, serialization: 'json' }); }
        catch { finish('offline'); return; }
        if (!c) { finish('offline'); return; }
        c.on('open', () => {
          if (peer !== p) return;
          up = c; lastPacket = Date.now(); finish();
        });
        c.on('data', m => {
          if (up !== c || !m?.all) return;
          all = new Map(Object.entries(m.all));
          all.delete(id);
          lastPacket = Date.now();
        });
        const dropped = () => {
          if (peer !== p) return;
          if (up === c) lost(); else finish('offline');
        };
        c.on('close', dropped);
        c.on('error', dropped);
      });
    });
  }
  async function lost() {
    if (healing || closed) return;
    healing = true;
    wipe();
    const deadline = Date.now() + 25000;
    for (let i = 0; i < 8 && !closed && Date.now() < deadline; i++) {
      await sleep(200 + Math.random() * 1200);
      if (closed) break;
      const claimError = await connect(true);
      if (claimError && !closed) await connect(false);
      if (hub || up) break;
    }
    healing = false;
    failed = !closed && !hub && !up;
  }
  const error = await connect(create);
  if (error) throw new Error(error);
  function transmit() {
    if (hub) {
      for (const [q, t] of seen) if (Date.now() - t > 8000) {
        conns.get(q)?.close();
        all.delete(q); conns.delete(q); seen.delete(q);
      }
      const o = Object.fromEntries(all); o[id] = mine;
      for (const c of conns.values()) if (c.open && c.dataChannel.bufferedAmount < 60000) {
        try { c.send({ all: o }); } catch { c.close(); }
      }
    } else if (up) {
      if (!up.open || Date.now() - lastPacket > 7000) return lost();
      if (up.dataChannel.bufferedAmount < 60000) {
        // A former hub reconnecting as a guest must not announce its old world.
        if (!mine.h) try { up.send({ i: id, d: mine }); } catch { lost(); }
      }
    }
  }
  // Avoid waiting a second 66 ms interval for an action or its acknowledgement.
  // Restart the heartbeat so a priority update doesn't double the next send.
  let tm = setInterval(transmit, 66);
  let lastPriority = -Infinity;
  return {
    id, alive: () => hub || !!up, failed: () => failed, canHost: () => hub,
    peers: () => all,
    set(d, urgent) {
      mine = d;
      if (!urgent || closed || Date.now() - lastPriority < 20) return;
      lastPriority = Date.now();
      clearInterval(tm);
      tm = setInterval(transmit, 66);
      transmit();
    },
    close() { closed = true; clearInterval(tm); wipe(); }
  };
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
