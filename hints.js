/* Use the same local interaction that the controls offer. No simulation changes. */
// Match the hook's launch point and lead. A yellow balloon outside the
// assisted range is a reason to reposition, not to keep firing blindly.
function coalInReach(W, p) {
  const c = Math.cos(W.tilt), s = Math.sin(W.tilt);
  const x = W.b.x + p.x * c - (p.y - 34) * s;
  const y = W.b.y + p.x * s + (p.y - 34) * c;
  return G.picksNear(W, W.b.x).some(o => {
    if (o.k !== 'coal' || W.gone[o.id]) return false;
    const lead = Math.hypot(o.x - x, o.y - y) / G.C.HOOKV;
    return Math.hypot(o.x - x - W.b.vx * lead, G.bob(o, W.T) - y - W.b.vy * lead) < G.C.HOOK - 15;
  });
}

function flightHint(W, s, scraping) {
  const p = s.me, local = s.players.find(q => q.p === p), m = local?.m;
  if (!m || s.help) return '';
  const use = s.pad ? ' X' : s.touch ? '「用」' : ' F', fire = s.pad ? ' B ' : s.touch ? '「鉤／掟」' : s.mouse ? '左鍵' : ' J ';
  const drop = s.pad ? '按 Y' : s.touch ? '撳「落」' : '按 S';
  const k = s.ctx?.k, t = W.T - W.t0;
  const to = x => s.pad ? (p.x > x ? '推左搖桿向左' : '推左搖桿向右') : p.x > x ? (s.touch ? '撳「左」' : '按 A 向左') : (s.touch ? '撳「右」' : '按 D 向右');
  const atStove = k === 'burn' || k === 'load';
  const stove = k === 'load' ? '撳' + use + ' 入煤' : k === 'burn' ? '㩒住' + use + ' 噴火升高'
    : p.on === 'p' ? drop + ' 落返籃底'
    : p.y <= -40 ? '落返籃底，行去中間個爐' : to(0) + '，行去中間個爐';
  const pick = k === 'pick' && W.items.find(o => o.id === s.ctx.i)?.k;
  const cargo = m.carry === 'box' || m.carry === 'goat';
  if (p.hang || m.hang) {
    if (G.crew(W) === 1) return '捉實！等一陣會自動爬返上嚟';
    return s.pad ? '按 RT 叫隊友拉你！' : s.touch ? '撳「救命」叫隊友拉你！' : '按 4 叫隊友拉你！';
  }
  if (k === 'pull') return '撳' + use + ' ' + s.ctx.t + '！';
  if (W.fuel <= 0) {
    if (m.carry === 'coal') return '冇燃料！' + stove;
    if (Object.values(W.P).some(q => q !== m && !q.hang && q.carry === 'coal')) return '隊友有煤！叫佢去中間入煤';
    const returning = W.hooks.find(h => h.c === 'coal');
    if (returning) return returning.by === local.id ? '鉤到煤！準備去中間入煤' : '隊友鉤到煤！留位畀佢入煤';
    if (cargo) return k === 'put' ? '冇燃料！撳' + use + ' 放低貨再搵煤' : '冇燃料！行開兩步放低貨再搵煤';
    if (pick === 'coal') return '冇燃料！撳' + use + ' 執煤';
    // The stove and vent can own the use button even within pickup range.
    // Only the actual pick context above can promise a pickup.
    let coal;
    for (const o of W.items) {
      if (o.k !== 'coal' || o.y < -40 || Math.abs(o.x) > G.C.HB) continue;
      if (!coal || Math.abs(o.x - p.x) < Math.abs(coal.x - p.x)) coal = o;
    }
    if (coal) {
      if (p.on === 'p') return '冇燃料！' + drop + ' 落籃底執煤';
      if (k === 'no') {
        // For coal under the stove, leave by the edge on the coal's side.
        const edge = (coal.x || p.x || 1) < 0 ? -G.C.HB : G.C.HB;
        return '冇燃料！' + to(edge) + ' 行出爐邊執煤';
      }
      return '冇燃料！' + to(coal.x) + ' 執煤';
    }
    if (coalInReach(W, p)) return '冇燃料！用' + fire + '鉤黃色氣球';
    if (W.b.y < -G.C.BAND * G.C.BANDS) {
      if (W.heat <= 46 || W.b.vy > 0) return '停放氣，等黃色氣球入射程';
      if (k === 'vent') return '飛得太高！㩒住' + use + ' 放氣';
      if (W.vent) return '放氣緊，留意下面黃色氣球';
      if (p.on === 'p') return drop + ' 落籃底，去左邊放氣';
      return '飛得太高！' + to(G.ST.vent) + ' 去放氣掣';
    }
    return '冇燃料！等黃色氣球入射程';
  }
  if (scraping) return '拖地喇！' + stove;
  if (!W.shield && G.inCloud(W, W.b.x, W.b.y - 150)) return '雷雲！快啲升高或者下降';
  if (k === 'patch') return '㩒住' + use + ' 補窿！';
  if (W.hit > 0 && W.why === '撞山') return '撞山！' + stove;
  if (W.b.x - W.storm < 930) {
    const wind = G.windAt(W, W.b.x, W.b.y - 60);
    if (wind < 0) return '逆風！避風暴要轉去綠色風層';
    if (wind >= 175) return '順風逃離風暴，留意下一段';
    return '避風暴！搵綠色順風層';
  }
  if (m.carry === 'coal' && W.fuel < 84) return stove;
  if (G.nextV(W) < 450) {
    if (cargo) return '見綠圈，用' + fire + '掟貨！';
    if (pick === 'box' || pick === 'goat') return '到村莊喇！撳' + use + ' ' + s.ctx.t;
  }
  if (W.lv !== 0) return '';
  if (m.s[0] < 1 && t < 20 && !cargo) return atStove ? stove : '想升高？' + stove;
  if (t < 16) return '右邊睇風向，綠色順風最快';
  if (cargo && m.s[2] < 1) return '粉紅旗係村莊，等綠圈先掟';
  if (!m.carry && m.s[1] < 1 && t < 60) return '用' + fire + '射鉤攞貨';
  return '';
}
if (typeof module !== 'undefined') module.exports = flightHint;
