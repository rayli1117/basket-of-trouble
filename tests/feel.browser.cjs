// Measure actual keydown to first painted acknowledgement, with symmetric
// artificial delay on BroadcastChannel. Loss applies to application updates.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const url = (process.env.GAME_URL || 'http://localhost:3210/') + '?net=local';
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const ctx = await browser.newContext({viewport:{width:800,height:450}});
    const errors = [];
    ctx.on('page', p => p.on('pageerror', e => errors.push(e.message)));
    ctx.setDefaultTimeout(9000);
    const host = await ctx.newPage();
    await host.goto(url);
    await host.click('#make');
    await host.waitForSelector('#code');
    const guest = await ctx.newPage();
    await guest.goto(url + '#' + await host.innerText('#code'));
    await guest.waitForSelector('#room');
    await host.click('#start');
    await guest.waitForFunction(() => DEBUG.W.ph === 'play');
    const id = await guest.evaluate(() => DEBUG.id);
    for (const p of [host,guest]) await p.evaluate(id => {
      const send = DEBUG.net.set, draw = R.frame;
      DEBUG.net.set = (d, urgent) => {
        const s = window.link;
        if (!s) return send(d, urgent);
        if (s.stop || (s.i++ * 37 + 13) % 100 < s.loss) { s.drops++; return; }
        const snapshot = structuredClone(d);
        setTimeout(() => send(snapshot, urgent), s.rtt / 2);
      };
      window.samples = [];
      addEventListener('keydown', e => {
        if (/^Digit/.test(e.code)) window.pressTime = performance.now();
      });
      R.frame = scene => {
        draw(scene);
        const q = scene.players.find(p => p.id === id);
        if (q) window.remoteX = q.p.x;
        if (window.pressTime && q.m.ack > samples.length) {
          samples.push(Math.round(performance.now() - pressTime));
          window.pressTime = 0;
        }
      };
    },id);
    for (const [rtt,loss] of [[80,1],[140,3],[200,5]]) {
      for (const p of [host,guest]) await p.evaluate(s => window.link = s,{rtt,loss,i:0,drops:0});
      await guest.waitForTimeout(250);
      for (let i=0;i<12;i++) {
        const count = await guest.evaluate(() => samples.length);
        await guest.keyboard.press(String(i%4+1));
        await guest.waitForFunction(n => samples.length > n,count);
        await guest.waitForTimeout(35 + i * 7);
      }
      const times = await guest.evaluate(() => samples.slice(-12).sort((a,b) => a-b));
      const drops = await Promise.all([host,guest].map(p => p.evaluate(() => link.drops)));
      console.log({rtt,loss,drops,median:(times[5]+times[6])/2,max:times[11]});
    }
    await guest.keyboard.press('f');
    await guest.waitForFunction(() => DEBUG.W.P[DEBUG.id].carry === 'coal');
    await guest.keyboard.down('a');
    await guest.waitForFunction(() => DEBUG.body.x < -95);
    await guest.evaluate(() => link.stop = true);
    await guest.keyboard.up('a');
    await host.waitForTimeout(850);
    const drift = await host.evaluate(id => Math.abs(remoteX - DEBUG.W.P[id].motion.x),id);
    console.log('Remote drift during silence',drift);
    await guest.evaluate(() => link.stop = false);
    await host.waitForFunction(id => Math.abs(remoteX - DEBUG.W.P[id].motion.x) < 3 && DEBUG.W.T - DEBUG.W.P[id].motion.t < .2,id);
    await host.evaluate(() => DEBUG.W.holes.push({id:9000,x:-120,p:1}));
    await guest.keyboard.down('Space');
    await guest.waitForFunction(() => DEBUG.body.on === 'p');
    await guest.keyboard.up('Space');
    await guest.keyboard.down('f');
    await host.waitForFunction(() => DEBUG.W.ev.some(e => e[1] === 'patched'));
    await guest.keyboard.up('f');
    // A short gap should show the sync warning and heal without promotion.
    await host.evaluate(() => link.stop = true);
    await guest.waitForSelector('#lost');
    assert.match(await guest.innerText('#lost'), /同步/);
    await host.evaluate(() => link.stop = false);
    await guest.waitForSelector('#lost',{state:'hidden'});
    assert.equal(await guest.evaluate(() => DEBUG.host),false);
    // Prevent the throw reaching the old host. Its last snapshot still has coal.
    await guest.evaluate(() => link.stop = true);
    await guest.keyboard.press('j');
    await host.close();
    await guest.waitForFunction(() => DEBUG.host);
    const state = await guest.evaluate(() => DEBUG.W);
    assert.equal(state.P[id].carry,'');
    assert.equal(state.ev.filter(e => e[1] === 'throw').length,1);
    assert.deepEqual(errors,[]);
    console.log('Pickup, jump, repair and pending throw across promotion passed');
    assert.ok(drift < 45);
  } finally { await browser.close(); }
})();
