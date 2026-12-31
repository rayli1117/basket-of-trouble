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
    assert.deepEqual(errors, []);
    console.log('Guest rescued host, both tabs agree');
  } finally {
    await browser.close();
  }
})();
