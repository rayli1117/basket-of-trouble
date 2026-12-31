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
  const en = typeof Lang !== 'undefined' && Lang.en;
  const interact = s.touch ? 'Use' : s.pad ? 'X' : 'F';
  const launch = s.touch ? 'Hook/Toss' : s.pad ? 'B' : s.mouse ? 'Click' : 'J';
  const action = en && s.ctx ? Lang.action(W, s.ctx) : '';
  const use = s.touch ? '「用」' : ' ' + interact, fire = s.touch ? '「鉤／掟」' : s.pad ? ' B ' : s.mouse ? '左鍵' : ' J ';
  const drop = en ? (s.touch ? 'Drop' : s.pad ? 'Y' : 'S') : (s.touch ? '撳「落」' : s.pad ? '按 Y' : '按 S');
  const k = s.ctx?.k, t = W.T - W.t0;
  const to = x => {
    const left = p.x > x;
    if (s.touch) return en ? (left ? 'Left' : 'Right') : (left ? '撳「左」' : '撳「右」');
    if (s.pad) return en ? (left ? 'Stick left' : 'Stick right') : (left ? '推左搖桿向左' : '推左搖桿向右');
    const input = left ? 'A' : 'D';
    return en ? input : '按 ' + input + (left ? ' 向左' : ' 向右');
  };
  const atStove = k === 'burn' || k === 'load';
  const stove = en ? (
    k === 'load' ? interact + ': Load coal' : k === 'burn' ? 'Hold ' + interact + ' to rise'
      : p.on === 'p' ? drop + ': Back to deck'
      : p.y <= -40 ? 'Land by the burner' : to(0) + ': Move to the burner'
  ) : k === 'load' ? '撳' + use + ' 入煤' : k === 'burn' ? '㩒住' + use + ' 噴火升高'
    : p.on === 'p' ? drop + ' 落返籃底'
    : p.y <= -40 ? '落返籃底，行去中間個爐' : to(0) + '，行去中間個爐';
  const pick = k === 'pick' && W.items.find(o => o.id === s.ctx.i)?.k;
  const cargo = m.carry === 'box' || m.carry === 'goat';
  if (p.hang || m.hang) {
    if (G.crew(W) === 1) return en ? 'Hang on! You’ll climb back up soon.' : '捉實！等一陣會自動爬返上嚟';
    return en ? (s.touch ? 'Help' : s.pad ? 'RT' : '4') + ': Call for rescue!' : s.touch ? '撳「救命」叫隊友拉你！' : s.pad ? '按 RT 叫隊友拉你！' : '按 4 叫隊友拉你！';
  }
  if (k === 'pull') return en ? interact + ': ' + action + '!' : '撳' + use + ' ' + s.ctx.t + '！';
  if (W.fuel <= 0) {
    if (m.carry === 'coal') return en ? 'No fuel! ' + stove : '冇燃料！' + stove;
    if (Object.values(W.P).some(q => q !== m && !q.hang && q.carry === 'coal')) return en ? 'Crew has coal! Ask them to load it' : '隊友有煤！叫佢去中間入煤';
    const returning = W.hooks.find(h => h.c === 'coal');
    if (returning) return returning.by === local.id
      ? (en ? 'Coal hooked! Head to the burner' : '鉤到煤！準備去中間入煤')
      : (en ? 'Crew hooked coal! Clear the burner' : '隊友鉤到煤！留位畀佢入煤');
    if (cargo && en) return k === 'put' ? interact + ': Put cargo down to get coal' : 'Move aside to put cargo down for coal';
    if (cargo) return k === 'put' ? '冇燃料！撳' + use + ' 放低貨再搵煤' : '冇燃料！行開兩步放低貨再搵煤';
    if (pick === 'coal') return en ? 'No fuel! ' + interact + ': Grab coal' : '冇燃料！撳' + use + ' 執煤';
    // The stove and vent can own the use button even within pickup range.
    // Only the actual pick context above can promise a pickup.
    let coal;
    for (const o of W.items) {
      if (o.k !== 'coal' || o.y < -40 || Math.abs(o.x) > G.C.HB) continue;
      if (!coal || Math.abs(o.x - p.x) < Math.abs(coal.x - p.x)) coal = o;
    }
    if (coal) {
      if (p.on === 'p') return en ? drop + ': Return to deck for coal' : '冇燃料！' + drop + ' 落籃底執煤';
      if (k === 'no') {
        // For coal under the stove, leave by the edge on the coal's side.
        const edge = (coal.x || p.x || 1) < 0 ? -G.C.HB : G.C.HB;
        return en ? to(edge) + ': Leave burner to grab coal' : '冇燃料！' + to(edge) + ' 行出爐邊執煤';
      }
      return en ? 'No fuel! ' + to(coal.x) + ': Move to coal' : '冇燃料！' + to(coal.x) + ' 執煤';
    }
    if (coalInReach(W, p)) return en ? launch + ': Hook yellow balloons for coal!' : '冇燃料！用' + fire + '鉤黃色氣球';
    if (W.b.y < -G.C.BAND * G.C.BANDS) {
      if (W.heat <= 46 || W.b.vy > 0) return en ? 'Stop venting. Wait for yellow balloons' : '停放氣，等黃色氣球入射程';
      if (k === 'vent') return en ? 'Too high! Hold ' + interact + ' to vent' : '飛得太高！㩒住' + use + ' 放氣';
      if (W.vent) return en ? 'Venting! Watch for yellow balloons below' : '放氣緊，留意下面黃色氣球';
      if (p.on === 'p') return en ? drop + ': Return to deck. Vent on the left' : drop + ' 落籃底，去左邊放氣';
      return en ? 'Too high! ' + to(G.ST.vent) + ': Find the vent' : '飛得太高！' + to(G.ST.vent) + ' 去放氣掣';
    }
    return en ? 'No fuel! Wait for yellow balloons in range' : '冇燃料！等黃色氣球入射程';
  }
  if (scraping) return en ? 'Scraping! ' + stove : '拖地喇！' + stove;
  if (!W.shield && G.inCloud(W, W.b.x, W.b.y - 150)) return en ? 'Thundercloud! Rise or drop now!' : '雷雲！快啲升高或者下降';
  if (k === 'patch') return en ? 'Hold ' + interact + ' to patch!' : '㩒住' + use + ' 補窿！';
  if (W.hit > 0 && W.why === '撞山') return en ? 'Hit a peak! ' + stove : '撞山！' + stove;
  if (W.b.x - W.storm < 930) {
    const wind = G.windAt(W, W.b.x, W.b.y - 60);
    if (wind < 0) return en ? 'Headwind! Find a green tailwind!' : '逆風！避風暴要轉去綠色風層';
    if (wind >= 175) return en ? 'Tailwind! Watch the next wind layer' : '順風逃離風暴，留意下一段';
    return en ? 'Storm! Find a green tailwind!' : '避風暴！搵綠色順風層';
  }
  if (m.carry === 'coal' && W.fuel < 84) return stove;
  if (G.nextV(W) < 450) {
    if (cargo) return en ? 'Green ring! ' + launch + ': Toss' : '見綠圈，用' + fire + '掟貨！';
    if (pick === 'box' || pick === 'goat') return en ? 'Village! ' + interact + ': ' + action : '到村莊喇！撳' + use + ' ' + s.ctx.t;
  }
  if (W.lv !== 0) return '';
  if (m.s[0] < 1 && t < 20 && !cargo) return atStove ? stove : en ? 'Rise? ' + stove : '想升高？' + stove;
  if (t < 16) return en ? 'Check wind on the right. Green is fastest.' : '右邊睇風向，綠色順風最快';
  if (cargo && m.s[2] < 1) return en ? 'Pink flags mark villages. Toss on green!' : '粉紅旗係村莊，等綠圈先掟';
  if (!m.carry && m.s[1] < 1 && t < 60) return en ? launch + ': Hook cargo' : '用' + fire + '射鉤攞貨';
  return '';
}
if (typeof module !== 'undefined') module.exports = flightHint;
