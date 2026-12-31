// Suppress incoming snapshots without closing the room, then simulate transport loss.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const roomUrl = require('./room-url.cjs');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const ctx = await browser.newContext();
    ctx.setDefaultTimeout(8000);
    const url = await roomUrl(ctx, process.env.GAME_URL || 'http://localhost:3210/');
    const host = await ctx.newPage();
    await host.goto(url);
    await host.click('#titleLanguage');
    await host.click('#make');
    await host.waitForSelector('#code');
    const guest = await ctx.newPage();
    await guest.goto(url + '#' + await host.innerText('#code'));
    await guest.waitForSelector('#room');
    await host.click('#start');
    await guest.waitForFunction(() => DEBUG.W.ph === 'play');
    async function check(page, english, cantonese) {
      await page.waitForSelector('#lost');
      assert.equal(await page.innerText('#lost'), english);
      // Read in the same task as each switch, before the next game tick.
      assert.deepEqual(await page.evaluate(() => [0,1].map(() => {
        document.querySelector('#menuLanguage').click();
        const status = document.querySelector('#lost');
        return [document.documentElement.lang, status.hidden, status.textContent];
      })), [['zh-HK',false,cantonese],['en',false,english]]);
    }
    await guest.keyboard.press('Escape');
    await guest.waitForSelector('#menuLanguage');
    await guest.evaluate(() => {
      const net = DEBUG.net, peers = net.peers;
      window.resumeSnapshots = () => { net.peers = peers; };
      net.peers = () => new Map();
    });
    await check(guest, 'Waiting for host sync…', '等緊房主同步…');
    await guest.evaluate(() => resumeSnapshots());
    await guest.waitForSelector('#lost', {state:'hidden'});
    await host.keyboard.press('Escape');
    await host.waitForSelector('#menuLanguage');
    for (const page of [host,guest]) {
      await page.evaluate(() => {
        const net = DEBUG.net, alive = net.alive;
        window.recover = () => { net.alive = alive; };
        net.alive = () => false;
      });
      await check(page, 'Reconnecting…', '斷咗線，重新連緊…');
      await page.evaluate(() => recover());
      await page.waitForSelector('#lost', {state:'hidden'});
    }
    console.log('Stale guest, offline host and guest, live language switches and recovery passed');
  } finally { await browser.close(); }
})();
