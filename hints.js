/* Use the same local interaction that the controls offer. No simulation changes. */
function flightHint(W, s, scraping) {
  const p = s.me, m = s.players.find(q => q.p === p)?.m;
  if (!m || s.help) return '';
  const en = typeof Lang !== 'undefined' && Lang.en;
  // A second pad may belong to another seat. Keep keyboard alternatives visible.
  const interact = s.touch ? 'Use' : s.pad ? 'F / X' : 'F';
  const launch = s.touch ? 'Hook/Toss' : s.pad ? 'J / B' : s.mouse ? 'Click' : 'J';
  const action = en && s.ctx ? Lang.action(W, s.ctx) : '';
  const use = s.touch ? '「用」' : ' ' + interact, fire = s.touch ? '「鉤／掟」' : s.pad ? ' J / B ' : s.mouse ? '左鍵' : ' J ';
  const k = s.ctx?.k, t = W.T - W.t0;
  const to = x => {
    const left = p.x > x;
    if (s.touch) return en ? (left ? 'Left' : 'Right') : (left ? '撳「左」' : '撳「右」');
    // Arrow keys and the D-pad both move. Pad A jumps, unlike keyboard A.
    const input = s.pad ? (left ? '←' : '→') : (left ? 'A' : 'D');
    return en ? input : '按 ' + input + (left ? ' 向左' : ' 向右');
  };
  const atStove = k === 'burn' || k === 'load';
  const stove = en ? (
    k === 'load' ? interact + ': Load coal' : k === 'burn' ? 'Hold ' + interact + ' to rise'
      : p.on === 'p' ? (s.touch ? 'Drop' : s.pad ? 'S / Y' : 'S') + ': Back to deck'
      : p.y <= -40 ? 'Land by the burner' : to(0) + ': Move to the burner'
  ) : k === 'load' ? '撳' + use + ' 入煤' : k === 'burn' ? '㩒住' + use + ' 噴火升高'
    : p.on === 'p' ? (s.touch ? '撳「落」' : s.pad ? '按 S / Y' : '按 S') + ' 落返籃底'
    : p.y <= -40 ? '落返籃底，行去中間個爐' : to(0) + '，行去中間個爐';
  const pick = k === 'pick' && W.items.find(o => o.id === s.ctx.i)?.k;
  const cargo = m.carry === 'box' || m.carry === 'goat';
  if (p.hang || m.hang) {
    if (G.crew(W) === 1) return en ? 'Hang on! You’ll climb back up soon.' : '捉實！等一陣會自動爬返上嚟';
    return en ? (s.touch ? 'Help' : s.pad ? '4 / RT' : '4') + ': Call for rescue!' : s.touch ? '撳「救命」叫隊友拉你！' : s.pad ? '按 4 / RT 叫隊友拉你！' : '按 4 叫隊友拉你！';
  }
  if (k === 'pull') return en ? interact + ': ' + action + '!' : '撳' + use + ' ' + s.ctx.t + '！';
  if (W.fuel <= 0) {
    if (m.carry === 'coal') return en ? 'No fuel! ' + stove : '冇燃料！' + stove;
    if (cargo) return en ? launch + ': Toss cargo first. We need fuel!' : '冇燃料！先掟走手上嘅貨';
    if (pick === 'coal') return en ? 'No fuel! ' + interact + ': Grab coal' : '冇燃料！撳' + use + ' 執煤';
    const coal = W.items.find(o => o.k === 'coal');
    if (coal && Math.abs(coal.x - p.x) > 40) return en ? 'No fuel! ' + to(coal.x) + ': Move to coal' : '冇燃料！' + to(coal.x) + ' 執煤';
    return en ? launch + ': Hook yellow balloons for coal!' : '冇燃料！用' + fire + '鉤黃色氣球';
  }
  if (scraping) return en ? 'Scraping! ' + stove : '拖地喇！' + stove;
  if (G.inCloud(W, W.b.x, W.b.y - 150)) return en ? 'Thundercloud! Rise or drop now!' : '雷雲！快啲升高或者下降';
  if (k === 'patch') return en ? 'Hold ' + interact + ' to patch!' : '㩒住' + use + ' 補窿！';
  if (W.b.x - W.storm < 930) return en ? 'Storm! Find a green tailwind!' : '避風暴！搵綠色順風層';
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
