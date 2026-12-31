// Use the real menu, canvas cues and keyboard. Only the empty-stove fixture
// and exact boundary positions are staged, independent of render cadence.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport:{width:960,height:600}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.addInitScript(() => {
      window.cue = '';
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text,...args) {
        if (String(text).startsWith('冇燃料！')) window.cue = text;
        return draw.call(this,text,...args);
      };
    });
    await page.goto(process.env.GAME_URL || 'http://localhost:3210/',{waitUntil:'domcontentloaded'});
    for (let i=0; i<3; i++) await page.click('#botN');
    await page.click('#solo');
    // Wait for the first simulation tick so spawn cannot reset a staged boundary position.
    await page.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.pos?.[DEBUG.id]);
    await page.evaluate(() => {
      const w = DEBUG.W;
      w.fuel = 0;
      w.items = w.items.filter(o => o.x === -70);
      w.b.y = -2000;
    });
    for (const x of [-38,-44,-52]) {
      await page.evaluate(x => {
        window.cue = '';
        Object.assign(DEBUG.body,{x,vx:0});
      },x);
      await page.waitForFunction(() => window.cue);
      const cue = await page.evaluate(() => window.cue);
      assert.match(cue,x === -38 ? /A 向左.*爐邊執煤/ : /撳 F 執煤/);
      if (x === -38) {
        await page.keyboard.press('f');
        assert.equal(await page.evaluate(() => DEBUG.W.P[DEBUG.id].carry),'');
      }
    }
    await page.keyboard.press('f');
    await page.waitForFunction(() => DEBUG.W.P[DEBUG.id].carry === 'coal');
    await page.keyboard.down('d');
    await page.waitForFunction(() => DEBUG.body.x >= -38);
    await page.keyboard.up('d');
    await page.waitForFunction(() => window.cue.includes('撳 F 入煤'));
    await page.keyboard.press('f');
    await page.waitForFunction(() => DEBUG.W.fuel > 0);
    const result = await page.evaluate(() => {
      const w = DEBUG.W;
      return [w.fuel,w.P[DEBUG.id].carry,w.items.length,w.ev.filter(e=>e[1]==='load').length];
    });
    assert.ok(result[0] > 30 && result[0] <= 34);
    assert.deepEqual(result.slice(1),['',0,1]);
    assert.deepEqual(errors,[]);
    console.log('Stove exit, pickup at -52 and return to load passed',result);
  } finally { await browser.close(); }
})();
