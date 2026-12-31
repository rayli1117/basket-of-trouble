// Same launch options as seats.browser.cjs. Stage the troublesome summit
// after joining normally so the browser can exercise real controls and HUD.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport:{width:960,height:600}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.addInitScript(() => {
      window.buttons = [];
      window.hints = new Set();
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text,...args) {
        if (/撞山|風暴/.test(text)) hints.add(text);
        return draw.call(this,text,...args);
      };
      Object.defineProperty(navigator,'getGamepads',{value:() => buttons.map((button,index) => ({
        id:'Test', index, connected:true, mapping:'standard', axes:[0,0],
        buttons:Array.from({length:17},(_,i) => ({pressed:i===button}))
      }))});
    });
    for (let seats=1; seats<=4; seats++) {
      await page.goto(process.env.GAME_URL || 'http://localhost:3210/', {waitUntil:'domcontentloaded'});
      await page.click('#lvA2');
      for (let i=0; i<3; i++) await page.click('#botN');
      await page.click('#solo');
      for (let i=1; i<seats; i++) {
        await page.evaluate(() => buttons.push(9));
        await page.waitForFunction(n => DEBUG.W.P['local-'+n], i);
        await page.evaluate(n => buttons[n-1]=-1, i);
      }
      await page.evaluate(() => {
        const w = DEBUG.W;
        Object.assign(w,{sd:719390981,T:w.t0+45,tb:100,storm:2896,heat:32});
        Object.assign(w.b,{x:3646,y:-965,vx:230,vy:140});
        hints.clear();
      });
      await page.waitForFunction(() => DEBUG.W.T-DEBUG.W.t0 > 45.46);
      const result = await page.evaluate(() => {
        const w = DEBUG.W;
        return [w.hp,w.ev.filter(e=>e[1]==='crash').length,Object.values(w.P).map(m=>m.kn),[...hints]];
      });
      assert.deepEqual(result.slice(0,3),[87,1,Array(seats).fill(1)]);
      assert.ok(result[3].some(t => t.startsWith('撞山！')));
      assert.ok(!result[3].some(t => t.includes('×')));
      await page.keyboard.down('d');
      await page.evaluate(() => buttons.fill(15));
      await page.waitForFunction(n => {
        const bodies = Object.values(DEBUG.W.pos);
        return bodies.length===n && bodies.every(p => p.stun<=0 && (p.vx>100 || p.x>=217));
      }, seats);
      await page.keyboard.up('d');
      console.log(seats,'seat(s) recovered control after one impact');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})();
