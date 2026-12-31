/* Couch players share one camera. Keep player numbers independent of bot slots. */
(function () {
'use strict';
const strip = document.getElementById('seatCues');
const cards = [];
let lastMode, lastEnglish;
function glyphs(pad) {
  if (pad === lastMode && Lang.en === lastEnglish) return;
  lastMode = pad; lastEnglish = Lang.en;
  document.body.classList.toggle('padMode', pad);
  document.querySelectorAll('#emo button').forEach((b,i) => {
    const key = pad ? ['LB','RB','LT','RT'][i] : i + 1;
    b.textContent = key + ' ' + (Lang.en && i === 2 ? 'Fuel' : Lang.t(['升高','落低','入煤','救命'][i]));
  });
}
function prompt(cue, world) {
  const {pad, touch, ctx, aim, m, held, missing} = cue;
  if (missing) return Lang.t('Start 接返');
  if (m.hang || !aim) return (pad ? 'RT ' : touch ? '' : '4 ') + Lang.t('救命');
  const action = ctx && (ctx.k === 'no' ? '' : pad ? 'X ' : touch ? '' : 'F ') + Lang.action(world, ctx);
  const fire = (pad ? 'B ' : touch ? '' : 'J ') + Lang.t(m.carry ? cue.ready ? '掟得！' : '掟' : aim.lock ? '鉤取' : '鉤');
  if (held && ctx?.hold) return action;
  return action ? action + ' · ' + fire : fire;
}
function update(cues, pad, world) {
  glyphs(pad);
  if (!cues) { if (!strip.hidden) strip.hidden = true; return; }
  if (strip.hidden) strip.hidden = false;
  for (const cue of cues) {
    const i = cue.seat;
    if (!cards[i]) {
      const card = document.createElement('div');
      const badge = document.createElement('b');
      badge.textContent = 'P' + (i + 1);
      card.append(badge, document.createElement('span'));
      cards[i] = card;
      strip.append(card);
    }
    const card = cards[i], text = prompt(cue, world);
    if (card.hidden) card.hidden = false;
    if (card.lastChild.textContent !== text) card.lastChild.textContent = text;
    if (card.style.getPropertyValue('--seat') !== cue.color) card.style.setProperty('--seat', cue.color);
  }
  for (let i = cues.length; i < cards.length; i++) if (!cards[i].hidden) cards[i].hidden = true;
}
function trajectories(g, cues, tilt, bottom) {
  const sin = Math.sin(tilt), cos = Math.cos(tilt);
  g.save();
  for (const {aim:a, color, seat, missing} of cues) {
    if (!a || missing) continue;
    g.strokeStyle = '#2b1b33';
    g.fillStyle = color;
    g.lineWidth = 2;
    const steps = a.throw ? 12 : a.lock ? Math.min(12, Math.floor(Math.hypot(a.lx,a.ly) / 40)) : 4;
    for (let i = 1; i <= steps; i++) {
      const t = i * (a.throw ? .05 : 40);
      const x = a.x + t * a.vx, y = a.y + t * a.vy + (a.throw ? 650 * t * t : 0);
      if (x * sin + y * cos + 6 > bottom) continue;
      g.globalAlpha = 1 - i / 19;
      g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    if (a.lock) {
      // Split the reticle into quadrants so teammates can share a target.
      const x = a.x + a.lx, y = a.y + a.ly, angle = seat * Math.PI / 2 + Math.PI / 4;
      g.globalAlpha = 1;
      g.beginPath(); g.arc(x, y, 39, angle - .68, angle + .68);
      g.lineWidth = 8; g.stroke();
      g.strokeStyle = color; g.lineWidth = 4; g.stroke();
      if (Math.abs(x) < 265 && y > -160) continue;
      const tx = x + Math.cos(angle) * 49, ty = y + Math.sin(angle) * 49;
      // A lock outside the playable strip still has a colour and action on its card.
      if (tx * sin + ty * cos + 20 > bottom) continue;
      g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.strokeStyle = '#2b1b33'; g.strokeText('P' + (seat + 1), tx, ty); g.fillText('P' + (seat + 1), tx, ty);
    }
  }
  g.restore();
}
window.SeatUI = {update, trajectories, top: () => strip.getBoundingClientRect().top};
})();
