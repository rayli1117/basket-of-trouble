// Default one-bot start. Exercise the standard polling path with synthetic pads.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(9000);
    await p.addInitScript(() => {
      window.joins = [];
      window.captions = new Set();
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        // Nameplates use maxWidth. Exclude the separate reticle captions.
        if (args.length === 3 && /^P[1-4]/.test(text)) captions.add(text);
        return draw.call(this, text, ...args);
      };
      Object.defineProperty(navigator, 'getGamepads', {value: () => joins.map((start,index) => ({
        id:'Test', index, connected:true, mapping:'standard', axes:[0,0],
        buttons:Array.from({length:17}, (_,i) => ({pressed:start && i === 9}))
      }))});
    });
    for (const height of [720,800]) {
      await p.setViewportSize({width:1280,height});
      await p.goto(process.env.GAME_URL || 'http://localhost:3210/', {waitUntil:'domcontentloaded'});
      await p.click('#solo');
      await p.waitForFunction(() => Object.values(DEBUG.W.P).some(m => m.bot));
      for (let seat=1;seat<=3;seat++) {
        await p.evaluate(i => { joins[i-1] = true; }, seat);
        await p.waitForFunction(i => DEBUG.W.P['local-'+i],seat);
        await p.evaluate(i => { joins[i-1] = false; },seat);
        assert.deepEqual(await p.evaluate(i => {
          const m = DEBUG.W.P['local-'+i];
          return [m.slot, m.n, DEBUG.W.pos['local-'+i]?.localSeat];
        },seat), [seat, 'P'+(seat+1), seat]);
        assert.ok(await p.isHidden('#toast'));
      }
      assert.ok(await p.evaluate(() => Object.values(DEBUG.W.P).every(m => !m.bot)));
      await p.evaluate(() => captions.clear());
      await p.waitForFunction(() => captions.size >= 4);
      assert.deepEqual(await p.evaluate(() => [...captions].sort()), ['P1 你','P2','P3','P4']);
      if (process.env.SHOTS) await p.screenshot({path: process.env.SHOTS + '/seats-' + height + '.png'});
      await p.evaluate(() => { DEBUG.W.hp = 0; });
      await p.waitForSelector('#end');
      assert.deepEqual(await p.locator('#stats td:first-child').allTextContents(), ['P1 你','P2','P3','P4']);
      console.log(height, 'default bot replaced, input seats, labels and results agree');
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})();
