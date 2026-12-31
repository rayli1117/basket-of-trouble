/* Windmill post. Decorative only, no input listeners, storage or world updates. */
const HomeScene = (() => {
  'use strict';
  const ink = '#2b1b33', paper = '#fff4cf', cherry = '#ee5341', gold = '#ffcf33';
  let selected, changed, last, still, route;
  const panel = document.getElementById('title');

  // Coordinates in this layer are measured from the right edge of a 900-high sky.
  function valley(g, width, t, palette, space) {
    const [top, , far, near] = palette;
    const sky = g.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, top);
    sky.addColorStop(.77, '#ffedbc');
    sky.addColorStop(1, '#ffc085');
    g.fillStyle = sky;
    g.fillRect(-width, 0, width, 900);
    g.lineJoin = g.lineCap = 'round';
    function oval(x, y, w, h, color) {
      g.fillStyle = color;
      g.beginPath(); g.ellipse(x, y, w, h, 0, 0, Math.PI * 2); g.fill();
    }
    function poly(fill, ...points) {
      g.beginPath();
      for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
      g.closePath(); g.fillStyle = fill; g.fill();
    }
    const sun = -185;
    oval(sun, 152, 110, 110, '#fff4bd40');
    oval(sun, 152, 89, 89, '#fff4bd70');
    oval(sun, 152, 74, 74, '#fff7c8');
    for (const [x, y, s] of [[-80,219,1],[-925,140,.94],[-1180,320,1.7],[-315,405,.6],[-670,296,.48]]) {
      g.save(); g.translate(x + Math.sin(t * .26 + x) * 19, y); g.scale(s,s);
      for (const [dx, r] of [[-96,22],[-48,46],[6,66],[70,39],[117,19]]) {
        oval(dx, -r * .45, r, r * .66, '#fff9e5');
      }
      oval(0, 1, 165, 10, '#fff9e5');
      oval(-85, 28, 51, 3, '#fff9e5');
      g.restore();
    }
    for (let i = 0; i < 3; i++) {
      const x = -312 + i * 40, y = 188 - (i % 2) * 27 + 4 * Math.sin(t + i);
      g.beginPath(); g.moveTo(x - 13, y - 4);
      g.quadraticCurveTo(x - 3, y - 4, x, y + 3);
      g.quadraticCurveTo(x + 5, y - 6, x + 14, y - 7);
      g.lineWidth = 4; g.strokeStyle = '#675473'; g.stroke();
    }

    for (let i = 0; i < width + 360; i += 310) {
      oval(-i, 865, 340, 300 + 68 * Math.cos(i), far);
    }
    for (let i = 0; i < width + 360; i += 310) {
      oval(-i - 110, 858, 270, 213 + 43 * Math.sin(i), near);
    }
    g.fillStyle = '#6fc8cb'; g.fillRect(-width, 741, width, 160);
    for (let i = 0; i < 34; i++) {
      oval(-(i * 127 % 1231) + 5 * Math.sin(i + t), 754 + i * 41 % 140, 18 + i % 5 * 7, 3, '#fffbcc99');
    }

    function house(x, y, s, tile) {
      g.save(); g.translate(x, y); g.scale(s, s);
      g.fillStyle = '#f3bd88'; g.fillRect(-48, -52, 98, 60);
      g.fillStyle = paper; g.fillRect(-48, -52, 53, 60);
      poly(tile, -57,-49, -22,-86, 21,-49, 57,-49, 28,-86, -22,-86);
      poly(paper, -48,-51, -22,-81, 6,-51);
      poly('#953e46', -60,-49, -22,-91, 16,-49, 6,-49, -22,-79, -50,-49);
      g.fillStyle = '#755066'; g.fillRect(-32, -30, 19, 30);
      oval(-22,-54,6,6,'#755066');
      for (const dx of [13,33]) g.fillRect(dx,-34,10,15);
      g.restore();
    }
    function tree(x, y, r) {
      g.fillStyle = '#864a44'; g.fillRect(x - 4, y - 2*r, 8, 2*r);
      oval(x, y - 2*r, r, r * 1.55, '#338777');
      oval(x - r*.14, y - r*2.42, r*.84, r*1.13, '#78b957');
      oval(x - r*.41, y - r*2.94, r*.25, r*.39, '#c5df69');
    }
    const compact = space < 870;
    g.save();
    if (compact) {
      g.translate(-236, 342); g.scale(.62, .62);
    } else {
      g.translate(0, 137); g.scale(.84, .84);
    }
    oval(-32, 757, 350, 56, '#378178');
    oval(-32, 737, 340, 49, '#badb65');
    tree(-64, 720, 25); tree(-323, 739, 15);
    house(-265, 735, .84, '#e2664d'); house(-38, 739, .93, '#d74f47');

    // A tapered limewashed tower with alternating sunlit and shaded sail cloth.
    g.save(); g.translate(-159, 578);
    poly(paper, -42,0, 42,0, 65,164, -65,164);
    poly('#f4bb83', 12,0, 42,0, 65,164, 33,164);
    poly('#cf4c40', -61,0, -20,-51, 20,-51, 61,0);
    poly('#fa7650', -61,0, -20,-51, 7,-51, -15,0);
    g.fillStyle = '#91455a'; g.fillRect(-55, 75, 110, 9);
    g.fillStyle = '#66485b'; g.fillRect(-16,132,32,32);
    oval(0,132,16,16,'#66485b');
    g.rotate(t * .29 + .45);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI/2);
      poly('#8f5052', -5,3, -5,-143, 30,-143, 18,-36, 4,-36, 4,3);
      poly('#ffedbc', 2,-138, 25,-138, 14,-41, 2,-41);
      for (const y of [-130,-111]) {
        g.fillStyle = '#e56648'; g.fillRect(2,y,20,9);
      }
    }
    oval(0,0,18,18,'#783f53'); oval(0,0,10,10,gold); g.restore();
    house(-202,761,.7,'#dc5b40'); tree(-99,764,20); tree(-302,758,13);
    g.restore();
    oval(-1010, 888, 495, 155, '#388378');
    oval(-1010, 855, 478, 134, '#a7d85b');
    house(-974,762,1.05,'#cf544b'); house(-862,770,.79,'#f6804d');
    tree(-797,795,30); tree(-748,810,18);
    // A path through the orchard; two split-rail fences follow the bank.
    poly('#f6d287',-902,770,-886,770,-814,800,-852,835,-898,835,-844,800);
    for (const start of [-1050, -722]) {
      g.save(); g.translate(start, 798); g.rotate(.12);
      g.fillStyle = '#ad6549'; g.fillRect(0,-14,110,7);
      for (let i = 0; i < 5; i++) {
        const x = 27*i;
        poly('#ffe3ab',x,-21,x+4,-27,x+9,-21,x+9,7,x,7);
      }
      g.restore();
    }
    for (const x of [-1080,-16]) {
      oval(x, 997, 427, 163, '#31836a');
      oval(x, 978, 419, 155, '#68b949');
      for (let i = 0; i < 19; i++) {
        const dx = i * 89 % 610 - 305, dy = 838 + dx*dx*.00052 + i*17 % 38;
        oval(x + dx,dy,7,5,i%3 ? '#ffd45a' : paper);
      }
    }
  }

  function draw(g, world, skin, time, quiet, palette, art) {
    const {width, height} = g.canvas;
    if (route === world.lv && selected === skin && still === quiet && time >= last &&
        (quiet || time - last < 1/30 - .001)) return;
    if (selected !== skin) changed = selected == null ? -1 : time;
    selected = skin; route = world.lv; still = quiet; last = time;
    const t = quiet ? 0 : time;
    const step = quiet ? 1 : Math.min(1, (time - changed) * 3);
    if (!width || !height) return;
    const scale = height / 900, w = width / scale;
    const bounds = panel.getBoundingClientRect();
    const left = bounds.right * w / innerWidth;
    const above = left > w * .86 && bounds.top > 60;
    const space = above ? w : w - left;
    g.save(); g.setTransform(scale,0,0,scale,width,0);
    valley(g, w, t, palette, space);
    const size = Math.min(above ? bounds.top / innerHeight * 1.18 : 1.08, space / 600);
    if (size > .18) {
      const x = -space * .535, y = (above ? bounds.top / innerHeight * 590 : 380) + 216 * size;
      g.translate(x, y + 9 * Math.sin(t * 1.4));
      g.scale(size,size);
      const cycle = (1 - Math.cos(t * 1.2)) / 2;
      g.rotate(.045 * Math.sin(t * 1.2) - .035);
      art.envelope(world);
      // Winged airmail seal over the stitched diamond band.
      g.save(); g.translate(0,-358);
      for (const side of [-1,1]) {
        g.save(); g.scale(side,1);
        for (let i = 2; i >= 0; i--) {
          g.beginPath(); g.moveTo(28, -22+i*14); g.lineTo(97-i*13, -34+i*19);
          g.quadraticCurveTo(89-i*13,-10+i*20,32,7+i*12);
          g.closePath(); art.shape(paper,4);
        }
        g.restore();
      }
      art.ell(0,0,52,52,ink,0); art.ell(0,0,47,47,gold,0);
      art.ell(0,0,39,39,'#bc3642',3);
      art.box(-26,-17,52,36,5,paper,3);
      g.beginPath(); g.moveTo(-24,-14); g.lineTo(0,5); g.lineTo(24,-14); art.shape(null,3);
      art.ell(0,5,6,6,cherry,2);
      g.restore();
      // Lines run behind the passengers. The triangular pennants follow the tilt.
      for (const side of [-1, 1]) {
        g.save(); g.scale(side, 1);
        g.beginPath(); g.moveTo(92,-189); g.quadraticCurveTo(160,-126,232,-169);
        art.shape(null,3);
        art.ell(232,-169,5,5,gold,3);
        for (let i = 0; i < 4; i++) {
          const u = .21 + i * .2;
          const dx = 92 + 136*u + 4*u*u, dy = -189 + 126*u - 106*u*u;
          g.beginPath(); g.moveTo(dx-10,dy); g.lineTo(dx+10,dy);
          g.lineTo(dx+3*Math.sin(t*2+i),dy+21); g.closePath();
          art.shape([cherry, gold, '#3cbbb8', paper][i], 2.5);
        }
        g.restore();
      }
      art.basketBack(world);

      function crew(offset, x, y, s, face, pose) {
        g.save(); g.translate(x,y); g.scale(face*s,s);
        art.animal((skin+offset)%4, art.COL[offset], pose);
        g.restore();
      }
      const pass = Math.max(0,Math.min(1,cycle*2-.5));
      const lift = 49 * cycle;
      g.beginPath(); g.moveTo(184,-51); g.quadraticCurveTo(286,-65,214,80-lift);
      art.shape(null,10); art.shape(null,5,paper);
      crew(3, 251, 125-lift, 1.23, -1, {air:true,hanging:true});
      crew(1, -181, -5, 1.32, 1, {reach:1-pass});
      crew(2, 153, -4, 1.38, 1, {use:true});
      art.basketFront(world);
      const hop = Math.sin(Math.PI * step);
      art.ell(-56,23,53,9,'#58314a66',0);
      crew(0,-56 - 14*(1-step),22 - hop*24,1.7 + .14*step,-1,{reach:pass});
      art.thing('box',-181+125*pass,-100-10*pass-42*4*pass*(1-pass),.09-.18*pass,1.64);
      if (hop > 0) {
        g.save(); g.globalAlpha = hop;
        for (let i=0; i<3; i++) {
          g.beginPath(); g.moveTo(6+13*i, -104+21*i);
          g.lineTo(13+16*i+hop*6, -120+25*i);
          art.shape(null,9); art.shape(null,4,gold);
        }
        g.restore();
      }
    }
    g.restore();
  }
  return { draw, leave() { selected = null; } };
})();
