// Simulated standard gamepads on one canvas. Local room is only for transition checks.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const p = await browser.newPage({viewport:{width:1280,height:720}});
    const errors = [];
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => {
      window.hw = [];
      Object.defineProperty(navigator, 'getGamepads', {value: () => hw.map((keys,index) => keys && ({
        index, id:'Standard', connected:true, mapping:'standard', axes:[0,0],
        buttons:Array.from({length:17}, (_,i) => ({pressed:keys.includes(i)}))
      }))});
    });
    await p.goto((process.env.GAME_URL || 'http://localhost:3210/') + '?net=local', {waitUntil:'domcontentloaded'});
    await p.waitForFunction(() => window.DEBUG && document.hasFocus());
    const send = (i, keys) => p.evaluate(async ([i, keys]) => {
      hw[i] = keys;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }, [i, keys]);
    const tap = async (i, b) => { await send(i,[b]); await send(i,[]); };
    const snap = async name => {
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS + '/' + name + '.png'});
    };
    const focus = async selector => {
      for (let i = 0; i < 20; i++) {
        if (await p.evaluate(s => document.activeElement.matches(s), selector)) return;
        await tap(0,13);
      }
      throw Error('Cannot select ' + selector);
    };
    await tap(0,0);
    await p.waitForFunction(() => DEBUG.W.ph === 'play');
    await tap(1,9);
    await p.waitForSelector('#seatCues');
    assert.deepEqual(await p.locator('#seatCues b').allTextContents(), ['P1','P2']);
    assert.equal(await p.evaluate(() => DEBUG.W.P['local-1'].slot), 1);
    assert.match(await p.innerText('#emo'), /LB/);
    assert.match(await p.innerText('#seatCues'), /B /);
    await snap('duo');
    await tap(2,9);
    await tap(3,9);
    await p.waitForFunction(() => Object.keys(DEBUG.W.P).length === 4 && Object.values(DEBUG.W.P).every(m => !m.bot));
    await p.waitForFunction(() => document.querySelectorAll('#seatCues b').length === 4);
    for (const [width,height] of [[1280,720],[960,540],[800,450]]) {
      await p.setViewportSize({width,height});
      await p.waitForFunction(w => innerWidth === w,width);
      const geometry = await p.evaluate(() => {
        const box = document.querySelector('#seatCues').getBoundingClientRect();
        return [box.left, box.right, box.bottom, document.querySelector('#emo').getBoundingClientRect().top];
      });
      assert.ok(geometry[0] >= 0 && geometry[1] <= width && geometry[2] <= geometry[3], JSON.stringify(geometry));
      await snap('crew-' + width);
    }
    // Repaint a copy of a four-seat frame over the first village. Keep the live
    // flight intact. Measure canvas text and the DOM cards in the same CSS pixels.
    for (const reducedMotion of ['no-preference','reduce']) {
      await p.emulateMedia({reducedMotion});
      for (const [width,height] of [[1280,720],[1280,800],[960,540],[800,450]]) {
        await p.setViewportSize({width,height});
        const result = await p.evaluate(async () => {
          const frame = R.frame;
          const s = await new Promise(resolve => {
            R.frame = current => { R.frame = frame; frame(current); resolve(structuredClone(current)); };
          });
          const w = s.W;
          w.sd = 542770030;
          w.tilt = .225;
          const v = G.seg(w,1).village;
          s.b = w.b = {x:v.x-222, y:-1462, vx:0, vy:0};
          const canvas = document.querySelector('canvas'), g = canvas.getContext('2d');
          const ratio = canvas.clientHeight / canvas.height;
          const top = document.querySelector('#seatCues').getBoundingClientRect().top;
          const {fillText, ellipse, arc} = g;
          const cases = [];
          let marks, ring, paths;
          function mark(name,x,y,half,height) {
            const t = g.getTransform(), pos = t.transformPoint(new DOMPoint(x,y));
            const scale = Math.hypot(t.c,t.d) * ratio;
            marks.push({name,x:pos.x*ratio,y:pos.y*ratio,half:half*scale,height:height*scale});
          }
          g.fillText = function(text,x,y,...args) {
            if (/村莊喺下面|秒爬返|^掟得！$|^\+3$/.test(text)) {
              if (text === '+3') mark(text,x-16,y,55,32);
              else mark(text,x,y,this.measureText(text).width/2+6,20);
            }
            return fillText.call(this,text,x,y,...args);
          };
          // Count the distinct trajectory colours actually drawn by the four seats.
          g.arc = function(x,y,r,...args) {
            if (r === 5 && R.COL.includes(this.fillStyle)) paths.add(this.fillStyle);
            return arc.call(this,x,y,r,...args);
          };
          g.ellipse = function(x,y,rx,ry,...args) {
            if (rx === 23 && ry === 23) mark('signal',x,y,26,26);
            if (rx === 34 && ry === 11) ring = x;
            return ellipse.call(this,x,y,rx,ry,...args);
          };
          try {
            // P1 is the primary thrower. Exercise all four trajectories, then
            // replace players with falls on the right and left rails in turn.
            for (const count of [1,2,3,0,4]) {
              const state = structuredClone(s);
              for (const cue of state.cues) {
                const q = state.players.find(q => q.m === cue.m);
                const hang = count === 4 || (cue.seat > 0 && cue.seat <= count);
                const side = cue.seat === 2 ? -1 : 1;
                Object.assign(q.m,{hang:hang ? 7.5 : 0,hx:side*232,carry:hang ? '' : 'box'});
                q.p.hang = hang;
                q.p.x = hang ? q.m.hx : [60,-60,130,-120][cue.seat];
                cue.aim = hang ? null : {throw:1,x:q.p.x,y:-44,vx:512,vy:-384};
                if (!cue.seat) state.aim = cue.aim;
              }
              paths = new Set();
              marks = [];
              ring = null;
              R.event([1,'deliver',222,0,3]);
              frame(state);
              cases.push({count,marks,ring,paths:paths.size});
            }
          } finally { delete g.fillText; delete g.ellipse; delete g.arc; R.clear(); }
          return {top,cases,expected:G.landing(w,60,-44,512,-384).x};
        });
        for (const {count,marks,ring,paths} of result.cases) {
          const info = JSON.stringify({width,height,reducedMotion,count,marks,ring});
          assert.equal(paths,4-count,info);
          assert.equal(marks.filter(m => m.name.includes('秒爬返')).length,count,info);
          assert.equal(marks.filter(m => m.name === 'signal').length,1 + Math.min(count,2),info);
          assert.ok(marks.some(m => m.name === '+3') && marks.some(m => m.name.includes('村莊')),info);
          assert.ok(marks.every(m => m.y+m.height <= result.top-8),info);
          const aim = marks.find(m => m.name === '掟得！');
          assert.equal(!!aim,count < 4,info);
          assert.equal(ring,count < 4 ? result.expected : null,info);
          if (aim) assert.ok(marks.every(m => m === aim ||
            Math.abs(aim.x-m.x) >= aim.half+m.half || Math.abs(aim.y-m.y) >= aim.height+m.height), info);
        }
      }
    }
    await p.emulateMedia({reducedMotion:'no-preference'});
    console.log('Four-seat village, receipt, throw and rescue labels clear cards at four sizes in both motion modes');
    await tap(0,9);
    await p.waitForSelector('#menu');
    assert.equal(await p.locator('#keys b').nth(4).getAttribute('data-pad'), 'X');
    await snap('assign');
    await focus('[data-seat="1"]');
    await tap(0,0);
    await tap(2,9);
    assert.match(await p.innerText('[data-seat="1"]'), /手掣 3/);
    assert.match(await p.innerText('[data-seat="2"]'), /手掣 2/);
    await tap(0,1);
    await p.waitForSelector('#menu', {state:'hidden'});
    await send(2,[14]);
    await p.waitForFunction(() => DEBUG.W.pos['local-1'].vx < 0);
    await send(2,[]);
    await send(2,null);
    await p.waitForSelector('#menu');
    assert.match(await p.innerText('#seatStatus'), /P2/);
    const frozen = await p.evaluate(() => DEBUG.W.T);
    await tap(4,9);
    assert.equal(await p.evaluate(() => DEBUG.W.T), frozen);
    assert.match(await p.innerText('[data-seat="1"]'), /手掣 5/);
    await tap(0,9);
    await p.waitForSelector('#menu', {state:'hidden'});
    console.log('P2 with bot, four seats, three sizes, swap, disconnect pause and recovery passed');
    await p.setViewportSize({width:1280,height:720});
    const run = await p.evaluate(() => DEBUG.W.run);
    // Keep the full round natural. No clock or world overrides.
    await p.waitForSelector('#end', {timeout:150000});
    await snap('local-end');
    const names = await p.locator('#stats tr td:first-child').allTextContents();
    assert.deepEqual(names, ['P1 你','P2','P3','P4']);
    await tap(0,0);
    await p.waitForFunction(run => DEBUG.W.run === run + 1 && DEBUG.W.ph === 'play',run);
    await send(4,[15]);
    await p.waitForFunction(() => DEBUG.W.pos['local-1'].vx > 0);
    await send(4,[]);
    await tap(0,9);
    await focus('#quit');
    await tap(0,0);
    await p.waitForSelector('#title');
    assert.ok(await p.isHidden('#seatCues'));
    // The collapsed mixer must not trap focus on the bot count.
    await focus('#title summary');
    await tap(0,0);
    await focus('#title [name=effects]');
    await tap(0,14);
    assert.equal(await p.inputValue('#title [name=effects]'), '95');
    await tap(0,15);
    await focus('#title summary');
    await tap(0,0);
    assert.equal(await p.isVisible('#sndTitle'), false);
    await focus('#make');
    await tap(0,0);
    await p.waitForSelector('#room');
    await tap(0,0);
    await p.waitForFunction(() => DEBUG.W.ph === 'play');
    await tap(1,9);
    assert.equal(await p.evaluate(() => Object.keys(DEBUG.W.P).length),1);
    await tap(0,9);
    assert.ok(await p.isHidden('#seatTools'));
    await focus('#quit');
    await tap(0,0);
    await p.waitForSelector('#title');
    await tap(0,0);
    await p.waitForFunction(() => DEBUG.W.ph === 'play' && !DEBUG.net);
    assert.ok(await p.isHidden('#seatCues'));
    assert.deepEqual(errors, []);
    console.log('Controller-only full round, rematch, local room and solo return passed');
  } finally { await browser.close(); }
})();
