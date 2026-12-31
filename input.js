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
  reset() { this.seats.length = Math.min(this.seats.length, 1); this.release(); }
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

// Only the primary controller navigates menus. Resolve buttons again after
// each selection because the game rebuilds its level chooser dynamically.
function navigate(panel, edge, fallback) {
  if (!(edge.jump || edge.up || edge.down || edge.l || edge.r)) return;
  const buttons = [...panel.querySelectorAll('button:not(:disabled)')].filter(b => b.getClientRects().length);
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

function controller({state, join, pause, notice}) {
  const pads = new PadSeats();
  const hints = document.querySelectorAll('#controllerHelp, #controllerJoin');
  let visible = false;
  const lost = seat => {
    if (seat < 0 || !state().active) return;
    if (state().local && !state().menu && state().phase === 'play') pause();
    notice('P' + (seat + 1) + ' 手掣斷線，撳 Start 接返');
  };
  addEventListener('gamepaddisconnected', e => lost(pads.disconnect(e.gamepad.index)));
  addEventListener('blur', () => pads.suspend());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pads.suspend(); });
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
      if (active && (d.edge.start || (menu && d.edge.fire))) {
        pause();
        return;
      }
      if (!active || menu || phase !== 'play') {
        const {edge} = pads.read(i);
        if (i !== 0) continue;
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
  return {frame, gameplay, reset: () => pads.reset(), release: () => pads.release()};
}

root.BasketInput = { PadSeats, controller };
})(globalThis);
