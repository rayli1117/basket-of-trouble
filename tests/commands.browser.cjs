// Four real browser tabs. Delay, drop and reorder guest sends at the Net boundary.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const context = await browser.newContext({viewport:{width:800,height:450}});
    const url = (process.env.GAME_URL || 'http://localhost:3210/') + '?net=local';
    const errors = [];
    context.setDefaultTimeout(18000);
    context.on('page', p => p.on('pageerror',e => errors.push(e.message)));
    const host = await context.newPage();
    await host.goto(url,{waitUntil:'domcontentloaded'});
    await host.click('#make');
    await host.waitForSelector('#code');
    const code = await host.innerText('#code');
    const crew = [host];
    while (crew.length < 4) {
      const p = await context.newPage();
      await p.goto(url + '#' + code,{waitUntil:'domcontentloaded'});
      await p.waitForSelector('#room');
      crew.push(p);
    }
    await host.click('#start');
    for (const p of crew) await p.waitForFunction(() => DEBUG.W.ph === 'play' && Object.keys(DEBUG.W.P).length === 4);
    const guest = crew[1], id = await guest.evaluate(() => DEBUG.id);
    await guest.evaluate(() => {
      const send = DEBUG.net.set;
      let next = 0;
      DEBUG.net.set = d => {
        const sample = structuredClone(d);
        if (d.q.length) window.lastIntent = sample;
        if (++next % 4 === 1) return;
        setTimeout(() => send(sample), next % 3 ? 120 : 360);
      };
    });
    await guest.keyboard.press('f');
    for (const p of crew) await p.waitForFunction(id => DEBUG.W.P[id]?.carry === 'coal',id);
    await guest.keyboard.press('j');
    await host.waitForFunction(id => DEBUG.W.P[id].ack === 2 && !DEBUG.W.P[id].carry,id);
    await guest.waitForFunction(() => DEBUG.W.P[DEBUG.id].ack === 2);
    await guest.keyboard.press('3');
    await host.waitForFunction(id => DEBUG.W.P[id].ack === 3 && DEBUG.W.call?.k === 2,id);
    assert.equal(await host.evaluate(() => DEBUG.W.ev.filter(e => e[1] === 'throw').length),1);
    console.log('Four tabs agree on pickup. Throw and call survive 120/360 ms delay and one in four sends dropped.');
    // Accelerate only the end trigger. Replay the old queue in a fresh envelope.
    await host.evaluate(() => { DEBUG.W.hp = 0; });
    await host.waitForSelector('#end');
    await host.click('#again');
    await guest.waitForFunction(() => DEBUG.W.run === 2);
    await guest.evaluate(() => {
      const send = DEBUG.net.set;
      const stale = structuredClone(lastIntent.q);
      stale[0][0] = 4;
      DEBUG.net.set = d => send({...d,q:stale});
    });
    await host.waitForFunction(id => DEBUG.W.P[id].motion && DEBUG.W.T - DEBUG.W.t0 > 1,id);
    assert.equal(await host.evaluate(() => DEBUG.W.call),undefined);
    assert.equal(await host.evaluate(id => DEBUG.W.P[id].ack,id),3);
    assert.deepEqual(errors,[]);
    console.log('Previous-run queue rejected after rematch');
  } finally { await browser.close(); }
})();
