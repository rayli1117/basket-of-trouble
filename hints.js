/* Use the same local interaction that the controls offer. No simulation changes. */
function flightHint(W, s, scraping) {
  const p = s.me, m = s.players.find(q => q.p === p)?.m;
  if (!m || s.help) return '';
  const use = s.pad ? ' X' : s.touch ? '「用」' : ' F', fire = s.pad ? ' B ' : s.touch ? '「鉤／掟」' : s.mouse ? '左鍵' : ' J ';
  const k = s.ctx?.k, t = W.T - W.t0;
  const to = x => s.pad ? (p.x > x ? '推左搖桿向左' : '推左搖桿向右') : p.x > x ? (s.touch ? '撳「左」' : '按 A 向左') : (s.touch ? '撳「右」' : '按 D 向右');
  const atStove = k === 'burn' || k === 'load';
  const stove = k === 'load' ? '撳' + use + ' 入煤' : k === 'burn' ? '㩒住' + use + ' 噴火升高'
    : p.on === 'p' ? (s.pad ? '按 Y' : s.touch ? '撳「落」' : '按 S') + ' 落返籃底'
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
    if (cargo) return '冇燃料！先掟走手上嘅貨';
    if (pick === 'coal') return '冇燃料！撳' + use + ' 執煤';
    const coal = W.items.find(o => o.k === 'coal');
    if (coal && Math.abs(coal.x - p.x) > 40) return '冇燃料！' + to(coal.x) + ' 執煤';
    return '冇燃料！用' + fire + '鉤黃色氣球';
  }
  if (scraping) return '拖地喇！' + stove;
  if (!W.shield && G.inCloud(W, W.b.x, W.b.y - 150)) return '雷雲！快啲升高或者下降';
  if (k === 'patch') return '㩒住' + use + ' 補窿！';
  if (W.b.x - W.storm < 930) return '避風暴！搵綠色順風層';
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
