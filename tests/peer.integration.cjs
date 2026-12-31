// Optional local test: vendored PeerJS, native WebRTC, loopback PeerServer.
const assert = require('node:assert/strict');
const { setTimeout: sleep } = require('node:timers/promises');
Object.assign(globalThis, require('@roamhq/wrtc'), {
  window: globalThis, WebSocket: require('ws'),
  location: { search: '', protocol: 'http:', hostname: '127.0.0.1' },
  PEER_OPTIONS: { host: '127.0.0.1', path: '/basket', port: Number(process.env.PEER_PORT || 9012),
    secure: false, config: {iceServers: []} }
});
require('../vendor/peerjs.min.js');
require('../net.js');
require('../sim.js');
require('../commands.js');

async function until(check) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await sleep(100);
  }
  throw Error('Timed out waiting for WebRTC peers');
}

async function exercise() {
  const room = Net.newCode(), code = 'v' + CrewInput.version + '-' + room, rooms = [];
  async function enter(create) {
    const r = await Net.open(code, create);
    r.set({c: 1, h: +create});
    rooms.push(r);
    return r;
  }
  try {
    const host = await enter(true);
    // PeerJS may close the channel before reporting peer-unavailable.
    for (const version of [2,3]) {
      const legacy = 'v' + version + '-' + room;
      await assert.rejects(Net.open(legacy, false), /noroom|offline/);
      const oldHost = await Net.open(legacy, true);
      try {
        const oldGuest = await Net.open(legacy, false);
        try {
          oldHost.set({v:version,h:1});
          oldGuest.set({v:version,h:0});
          await until(() => oldHost.peers().has(oldGuest.id) && oldGuest.peers().has(oldHost.id));
          assert.equal(host.peers().size,0);
          assert.equal(oldGuest.peers().size,1);
          console.log(`Same four letters, v${version} and current rooms isolated`);
        } finally { oldGuest.close(); }
      } finally { oldHost.close(); }
    }
    const a = await enter(false), b = await enter(false);
    await until(() => rooms.every(r => r.peers().size === 2));
    const w = G.newWorld(7);
    for (const r of rooms) G.addPlayer(w,r.id,{});
    G.startRun(w,7,0);
    const action = CrewInput.command(w,a.id,1,'use','pick',w.items[1].id,w.T);
    const sample = {v:CrewInput.version,c:2,h:0,r:w.run,g:w.P[a.id].gen,s:0,n:'guest',k:1,
      p:[-60,0,0,0,1,1,0,0,0,0], q:[action]};
    a.set(sample,true);
    await until(() => host.peers().get(a.id)?.c === 2);
    assert.ok(CrewInput.receive(w,a.id,host.peers().get(a.id)));
    assert.equal(w.P[a.id].carry,'coal');
    host.set({c:3,h:1,w:G.pack(w)},true);
    await until(() => [a,b].every(r => r.peers().get(host.id)?.w?.P[a.id]?.[8] === 1));
    const saved = G.unpack(b.peers().get(host.id).w);
    assert.equal(saved.P[a.id].carry,'coal');
    console.log('Guest pickup and acknowledgement crossed real WebRTC channels');
    host.close();
    await until(() => a.canHost() !== b.canHost());
    const [winner, other] = a.canHost() ? [a, b] : [b, a];
    winner.set({c: 4, h: 1});
    await until(() => other.peers().get(winner.id)?.c === 4);
    for (const r of [winner, other]) {
      assert.equal(r.peers().size, 1);
      assert.ok(!r.peers().has(host.id));
    }
    const late = await enter(false);
    await until(() => late.peers().get(winner.id)?.c === 4 && winner.peers().has(late.id));
    assert.equal(late.peers().size, 2);
    console.log('Real WebRTC passed: three peers, host departure, new host, reconnect, late join');
  } finally { rooms.forEach(r => r.close()); }
}
// Native WebRTC workers can linger after all peer connections close.
exercise().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
