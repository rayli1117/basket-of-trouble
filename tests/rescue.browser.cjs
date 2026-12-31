// Run against the real static site with Playwright and Chromium (see README).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.GAME_URL || 'http://localhost:3210/';
async function jumpOff(page) {
  await page.keyboard.down('d');
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction(() => DEBUG.body.hang);
  } finally {
    await page.keyboard.up('Space');
    await page.keyboard.up('d');
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const context = await browser.newContext({ viewport: {width: 1100, height: 700} });
    const errors = [];
    context.on('page', page => {
      page.setDefaultTimeout(10000);
      page.on('pageerror', e => errors.push(e.message));
    });
    const host = await context.newPage();
    await host.goto(url, {waitUntil: 'domcontentloaded'});
    await host.click('#solo');
    await host.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.pos?.['bot-阿笠']);
    await jumpOff(host);
    // Reproduce a teammate repairing the upper deck when the player falls.
    await host.evaluate(() => {
      if (!DEBUG.W.P.me.hang) throw new Error('Fall ended before the perch setup');
      const p = DEBUG.W.pos['bot-阿笠'];
      Object.assign(p, {x: 140, y: -128, on: 'p', vx: 0, vy: 0});
    });
    await host.waitForFunction(() => !DEBUG.body.hang && DEBUG.W.P['bot-阿笠'].s[3] === 1);
    console.log('Solo perch rescue passed');

    const peerPort = Number(process.env.PEER_PORT);
    if (peerPort) {
      await context.addInitScript(port => {
        window.PEER_OPTIONS = {host: '127.0.0.1', port, path: '/basket', secure: false, config: {iceServers: []}};
      }, peerPort);
    }
    const roomUrl = peerPort ? url : url + '?net=local';
    await host.goto(roomUrl, {waitUntil: 'domcontentloaded'});
    await host.click('#make');
    await host.waitForSelector('#code');
    const code = await host.innerText('#code');
    const guest = await context.newPage();
    await guest.goto(roomUrl, {waitUntil: 'domcontentloaded'});
    await guest.fill('#codeIn', code);
    await guest.click('#joinF button');
    await guest.waitForFunction(() => !document.querySelector('#room').hidden || /搵唔到|連唔到|滿咗|出錯/.test(document.querySelector('#msg').textContent));
    assert.equal(await guest.innerText('#msg'), '');
    await host.click('#start');
    await guest.waitForFunction(() => DEBUG.W.ph === 'play');
    await jumpOff(host);
    await guest.waitForFunction(() => Object.values(DEBUG.W.P).some(p => p.hang));
    await guest.keyboard.down('d');
    await guest.waitForFunction(() => DEBUG.body.x > 150);
    await guest.keyboard.up('d');
    await guest.keyboard.press('f');
    for (const page of [host, guest]) {
      await page.waitForFunction(() => {
        const crew = Object.values(DEBUG.W.P);
        return !DEBUG.body.hang && crew.some(p => p.slot === 0 && p.rs === 1 && !p.hang)
          && crew.some(p => p.slot === 1 && p.s[3] === 1);
      });
    }
    console.log('Guest rescued host, both tabs agree');

    const rescuer = await context.newPage();
    await rescuer.goto(roomUrl, {waitUntil: 'domcontentloaded'});
    await rescuer.fill('#codeIn', code);
    await rescuer.click('#joinF button');
    await rescuer.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.P[DEBUG.id]?.slot === 2
      && document.body.classList.contains('playing'));
    await rescuer.evaluate(() => Object.assign(DEBUG.body, {x: 160, y: 0, vx: 0, vy: 0, on: 'f'}));
    // Stage two falls one frame apart, then use the actual client prompt and F input.
    await host.evaluate(() => {
      const w = DEBUG.W, first = Object.keys(w.P).find(id => w.P[id].slot === 1);
      G.act(w, first, [0, 'fall', 240, 80]);
      G.stepWorld(w, w.pos, .016);
      G.act(w, DEBUG.id, [0, 'fall', 240, 80]);
    });
    await rescuer.waitForFunction(() => {
      const hanging = Object.values(DEBUG.W.P).filter(p => p.hang);
      return hanging.length === 2 && hanging[0].hang === hanging[1].hang;
    });
    assert.equal(await rescuer.evaluate(() => {
      const {W, id, body} = DEBUG;
      return W.P[G.context(W, id, body.x, body.y)?.q]?.slot;
    }), 1);
    await rescuer.keyboard.press('f');
    for (const page of [host, guest, rescuer]) {
      await page.waitForFunction(() => {
        const crew = Object.values(DEBUG.W.P);
        return crew.some(p => p.slot === 0 && p.hang)
          && crew.some(p => p.slot === 1 && !p.hang && p.rs === 1)
          && crew.some(p => p.slot === 2 && p.s[3] === 1);
      });
    }
    assert.deepEqual(errors, []);
    console.log('Three tabs agree on the earlier same-rail fall after a single F press');
  } finally {
    await browser.close();
  }
})();
