/* Standard Gamepad layout. The browser index identifies a device, never a player. */
(function (root) {
'use strict';
function sample(pad) {
  const b = i => !!pad.buttons[i]?.pressed;
  const x = pad.axes[0] || 0, y = pad.axes[1] || 0;
  return {
    l: b(14) || x < -.35, r: b(15) || x > .35,
    up: b(12) || y < -.65, down: b(13) || y > .65,
    jump: b(0), fire: b(1), use: b(2), drop: b(3) || b(13),
    start: b(9), climb: b(4), descend: b(5), coal: b(6), help: b(7)
  };
}

class PadSeats {
  constructor() {
    this.seats = [];
    this.devices = new Map();
    this.suspended = false;
  }
  reset() { this.seats.length = this.seats[0]?.device ? 1 : 0; this.release(); }
  release() {
    for (const d of this.devices.values()) {
      d.blocked = true;
      d.held = {};
      d.edge = {};
    }
  }
  suspend() { this.suspended = true; this.release(); }
  disconnect(index) {
    const device = this.devices.get(index);
    this.devices.delete(index);
    if (!device) return -1;
    const seat = this.seats.findIndex(s => s?.device === device);
    if (seat >= 0) this.seats[seat].device = null;
    return seat;
  }
  bind(seat, device) {
    if (seat < 0 || seat > 3 || this.seats[seat]?.device || this.devices.get(device.index) !== device) return false;
    if (this.seats.some(s => s?.device === device)) return false;
    this.seats[seat] = {device, index: device.index, id: device.id};
    return true;
  }
  reassign(target, device) {
    if (!Number.isInteger(target) || target < 0 || target > 3 || this.devices.get(device.index) !== device) return false;
    const from = this.seats.findIndex(s => s?.device === device);
    if (from === target) return true;
    const previous = this.seats[target];
    // Never strand an extra player by moving their only device to an empty seat.
    if (from > 0 && !previous?.device) return false;
    if (from >= 0) this.seats[from] = previous?.device ? previous : undefined;
    this.seats[target] = {device, index:device.index, id:device.id};
    this.release();
    return true;
  }
  vacant(device) {
    const same = this.seats.findIndex(s => s && !s.device && s.index === device.index && s.id === device.id);
    return same >= 0 ? same : this.seats.findIndex(s => s && !s.device);
  }
  read(seat) {
    const d = this.seats[seat]?.device;
    if (!d) return {held: {}, edge: {}};
    const result = {held: d.held, edge: d.edge};
    d.edge = {};
    return result;
  }
  poll(pads, lost) {
    const live = new Map();
    for (const p of pads) if (p && p.connected !== false && p.mapping === 'standard') live.set(p.index, p);
    for (const [index, d] of this.devices) if (live.get(index)?.id !== d.id) {
      const seat = this.disconnect(index);
      if (seat >= 0) lost(seat);
    }
    for (const [index, pad] of live) {
      let d = this.devices.get(index);
      if (!d) {
        d = {index, id: pad.id, held: {}, edge: {}, blocked: this.suspended};
        this.devices.set(index, d);
      }
      const held = sample(pad);
      if (d.blocked) {
        d.blocked = Object.values(held).some(Boolean);
        continue;
      }
      for (const key in held) if (held[key] && !d.held[key]) d.edge[key] = true;
      d.held = held;
    }
    this.suspended = false;
  }
}

// The first connected seat navigates menus. Resolve buttons again after
// each selection because the game rebuilds its level chooser dynamically.
function navigate(panel, edge, fallback) {
  if (!(edge.jump || edge.up || edge.down || edge.l || edge.r)) return;
  // Chromium can report rectangles for controls inside a closed disclosure.
  const controls = 'button:not(:disabled), .mixer summary, .mixer input[type=range]';
  const buttons = [...panel.querySelectorAll(controls)].filter(b =>
    (b.tagName === 'SUMMARY' || !b.closest('details:not([open])')) && b.getClientRects().length);
  const current = document.activeElement;
  if (buttons.includes(current) && current.type === 'range' && (edge.l || edge.r)) {
    current.value = Number(current.value) + (edge.r ? 5 : -5);
    current.dispatchEvent(new Event('input', {bubbles:true}));
    current.dispatchEvent(new Event('change', {bubbles:true}));
    return;
  }
  if (!buttons.length) return;
  let i = buttons.indexOf(document.activeElement);
  if (i < 0) i = Math.max(0, buttons.findIndex(b => b.id === fallback));
  if (edge.up || edge.l) i = (i + buttons.length - 1) % buttons.length;
  else if (edge.down || edge.r) i = (i + 1) % buttons.length;

  const button = buttons[i];
  button.focus();
  if (edge.jump) {
    button.click();
    const next = document.getElementById(button.id);
    if (next && panel.contains(next)) next.focus();
  }
}

function controller({state, join, pause, notice, primary}) {
  const pads = new PadSeats();
  const hints = document.querySelectorAll('#controllerHelp, #controllerJoin');
  let visible = false, target = null;
  const tools = document.getElementById('seatTools');
  const message = document.getElementById('seatStatus');
  function refresh() {
    const {local,menu,count} = state();
    tools.hidden = !(local && menu && (visible || count > 1 || pads.seats[0]));
    if (tools.hidden) { target = null; return; }
    const missing = [];
    for (const button of tools.querySelectorAll('[data-seat]')) {
      const seat = Number(button.dataset.seat);
      button.hidden = seat >= count;
      if (button.hidden) continue;
      const d = pads.seats[seat]?.device;
      button.textContent = 'P' + (seat + 1) + ' · ' + (d ? Lang.t('手掣 ') + (d.index + 1) : Lang.t(seat ? '斷線' : '鍵盤'));
      button.setAttribute('aria-pressed', String(target === seat));
      if (!d && seat) missing.push('P' + (seat + 1));
    }
    message.textContent = target !== null ? Lang.en ? `Press Start on the pad for P${target + 1}. B cancels.` : '用想配俾 P' + (target + 1) + ' 嘅手掣撳 Start，B 取消'
      : missing.length ? missing.join(Lang.en ? ', ' : '、') + Lang.t(' 等緊手掣，撳 Start 接返') : Lang.t('揀座位換手掣，已配對嘅會互換');
  }
  tools.addEventListener('click', e => {
    const b = e.target.closest('[data-seat]');
    if (b) { const seat = Number(b.dataset.seat); target = target === seat ? null : seat; refresh(); }
  });
  const lost = seat => {
    if (seat === 0) primary(false);
    if (seat < 0 || !state().active) return;
    if (state().local && !state().menu && state().phase === 'play') pause();
    refresh();
    notice('P' + (seat + 1) + ' 手掣斷線，撳 Start 接返');
  };
  addEventListener('gamepaddisconnected', e => lost(pads.disconnect(e.gamepad.index)));
  function suspend() {
    pads.suspend();
    const s = state();
    if (s.local && !s.menu && s.phase === 'play' && pads.seats.some(s => s?.device)) pause();
  }
  addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  function frame() {
    if (document.hidden || !document.hasFocus()) { if (!pads.suspended) pads.suspend(); return; }
    let devices;
    try { devices = navigator.getGamepads?.() || []; } catch { devices = []; }
    pads.poll(devices, lost);
    const {active, local, phase, menu} = state();
    const present = pads.devices.size > 0;
    if (present !== visible) {
      visible = present;
      for (const hint of hints) hint.hidden = !present;
      refresh();
    }
    if (target !== null && menu && local) {
      for (const d of pads.devices.values()) {
        const {fire, start} = d.edge;
        d.edge = {};
        if (!fire && !start) continue;
        if (start && !pads.reassign(target, d)) {
          message.textContent = Lang.t('呢位隊友需要手掣，請用另一支。B 取消');
          return;
        }
        if (start) primary(!!pads.seats[0]?.device);
        target = null;
        pads.release();
        refresh();
        return;
      }
      return;
    }
    const playing = active && phase === 'play';
    for (const d of pads.devices.values()) {
      if (pads.seats.some(s => s?.device === d)) continue;
      const edge = d.edge;
      d.edge = {};
      if (!Object.keys(edge).length) continue;
      const vacant = pads.vacant(d);
      if (edge.start && vacant >= 0) {
        pads.bind(vacant, d);
        if (vacant === 0) primary(true);
        refresh();
        notice('P' + (vacant + 1) + ' 手掣接返喇');
      } else if (edge.start && local && playing && !menu) {
        const seat = join();
        if (seat !== null) pads.bind(seat, d);
      } else if (!pads.seats[0]?.device && (!active || vacant < 0)) {
        // Moving an unassigned stick must not steal the keyboard player's seat.
        if (playing && !menu && !(edge.jump || edge.use || edge.fire || edge.drop)) continue;
        pads.bind(0, d);
        d.edge = edge;
      }
    }
    for (let i = 0; i < pads.seats.length; i++) {
      const d = pads.seats[i]?.device;
      if (!d) continue;
      if (i === 0 && Object.keys(d.edge).length) primary(true);
      if (active && (d.edge.start || (menu && d.edge.fire))) {
        pause();
        return;
      }
      if (!active || menu || phase !== 'play') {
        const {edge} = pads.read(i);
        if (i !== pads.seats.findIndex(s => s?.device)) continue;
        if (edge.fire && active) {
          document.getElementById(phase === 'lobby' ? 'leave' : 'endquit').click();
          return;
        }
        const panel = !active ? 'title' : menu ? 'menu' : phase === 'lobby' ? 'room' : 'end';
        navigate(document.getElementById(panel), edge, {title:'solo', menu:'resume', room:'start', end:'again'}[panel]);
      }
    }
  }
  function gameplay(seat, world, id, p, send, fire) {
    const {held, edge} = pads.read(seat);
    p.use = false;
    for (const [i, key] of ['climb', 'descend', 'coal', 'help'].entries()) if (edge[key]) send('emo', i);
    if (!p.hang && (held.use || edge.use)) {
      const c = G.context(world, id, p.x, p.y);
      p.use = !!(held.use && c?.hold);
      if (edge.use && c && !c.hold && c.k !== 'no') send('use', c.k, c.q ?? c.i);
    }
    if (edge.fire) fire();
    return { l: held.l, r: held.r, j: edge.jump, jh: held.jump, d: edge.drop };
  }
  return {frame, gameplay, refresh, connected: seat => !!pads.seats[seat]?.device,
    reset() { target = null; pads.reset(); }, release: () => pads.release()};
}

root.BasketInput = { PadSeats, controller };
})(globalThis);
