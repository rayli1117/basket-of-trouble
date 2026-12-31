// Trigger a real fall, then switch languages before its alert expires.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.alertsDrawn = [];
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        if (/跌咗出去|Overboard|風車泵/.test(text)) alertsDrawn.push([document.documentElement.lang, text]);
        return draw.call(this, text, ...args);
      };
    });
    await page.goto(process.env.GAME_URL || 'http://localhost:3210/', {waitUntil:'domcontentloaded'});
    const original = await page.inputValue('#name');
    assert.match(original, /^飛行員\d+$/);
    await page.click('#solo');
    await page.waitForFunction(() => DEBUG.W.ph === 'play');
    await page.keyboard.down('d');
    await page.waitForFunction(() => DEBUG.body.x > 65);
    await page.keyboard.down('Space');
    await page.waitForFunction(() => DEBUG.body.hang && alertsDrawn.length > 0);
    await page.keyboard.up('Space');
    await page.keyboard.up('d');
    await page.keyboard.press('Escape');
    await page.click('#menuLanguage');
    await page.waitForFunction(() => alertsDrawn.some(([lang]) => lang === 'en'));
    const alerts = await page.evaluate(() => alertsDrawn);
    assert(alerts.some(([lang, text]) => lang === 'zh-HK' && text.includes('右邊跌咗出去')));
    assert(alerts.filter(([lang]) => lang === 'en').every(([, text]) => text.includes('Overboard on the right!')));
    await page.click('#resume');
    if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/switch.png'});
    await page.keyboard.press('Escape');
    await page.click('#quit');
    assert.equal(await page.inputValue('#name'), original.replace('飛行員','Pilot'));
    // An explicitly chosen name that looks generated must survive switching and reload.
    await page.fill('#name', '飛行員44');
    await page.click('#titleLanguage');
    await page.click('#solo');
    await page.keyboard.press('Escape');
    await page.click('#menuLanguage');
    await page.click('#quit');
    assert.equal(await page.inputValue('#name'), '飛行員44');
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.inputValue('#name'), '飛行員44');
    const directions = await page.evaluate(() => {
      const w = G.newWorld(7, 0);
      const me = {on:'p',x:-140,y:-128}, m = {carry:''};
      const s = {me,players:[{id:'me',p:me,m}]};
      w.P.me = m;
      w.fuel = 0;
      w.heat = 85;
      w.b.y = -2000;
      return ['keyboard','pad','touch'].map(mode => {
        s.pad = mode === 'pad';
        s.touch = mode === 'touch';
        w.items = [{k:'coal',x:-70,y:0}];
        const coal = flightHint(w,s,false);
        w.items = [];
        return [coal,flightHint(w,s,false)];
      });
    });
    for (const [i,key] of ['S','Y','Drop'].entries()) {
      assert.deepEqual(directions[i],[key + ': Return to deck for coal',key + ': Return to deck. Vent on the left']);
    }
    // Repaint a live frame copy with route events. The simulation stays untouched.
    await page.click('#lvA4');
    await page.click('#solo');
    await page.waitForFunction(() => DEBUG.W.ph === 'play');
    const labels = await page.evaluate(async () => {
      const frame = R.frame;
      const state = await new Promise(resolve => {
        R.frame = current => { R.frame = frame; frame(current); resolve(structuredClone(current)); };
      });
      const w = state.W, g = document.querySelector('#c').getContext('2d');
      const draw = g.fillText, text = [];
      g.fillText = function (t, ...args) { text.push(t); return draw.call(this, t, ...args); };
      try {
        w.holes = [{x:-140, p:0}];
        w.job = {kind:'pump', a:1, b:0, left:12};
        R.event([1,'pump',0,-110,23]);
        R.event([2,'deflect',0,0,0]);
        R.event([3,'relay',0,-110]);
        frame(state);
        w.job = {kind:'relay', a:0, b:0, left:11};
        w.vent = true;
        frame(state);
        w.job.a = 1;
        w.blast = true;
        frame(state);
        w.job = null;
        w.shield = 15;
        frame(state);
      } finally { delete g.fillText; }
      return text;
    });
    for (const label of ['Pump +23 fuel', 'Rock smashed!', 'Shield on!', 'Step on both pads',
      'Stop venting, burn', 'Stop burning, vent', 'Shield  15s', 'Left tear']) {
      assert(labels.includes(label), label);
    }
    assert.deepEqual(labels.filter(t => /\p{Script=Han}/u.test(t)), []);
    await page.keyboard.press('Escape');
    await page.click('#menuLanguage');
    await page.waitForFunction(() => alertsDrawn.some(([lang,text]) => lang === 'zh-HK' && text === '風車泵 +23 燃料'));
    console.log('Pump, shield, deflection and repair prompts translated, including active fuel amounts.');
    assert.deepEqual(errors, []);
    console.log('Right-rail alert retranslated during play. Generated and custom names preserved.');
  } finally { await browser.close(); }
})();
