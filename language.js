// Translate presentation only. World state and player names stay in their original form.
const Lang = (() => {
  'use strict';
  const en = {
    '手掣 A 確認。自己開波後，其他手掣撳 Start 加入，最多 4 人。': 'A selects. Start a solo game, then press Start on extra pads to join (up to 4).',
    'Start 選單，A 確認，B 返回。LB 升高、RB 落低、LT 入煤、RT 救命。': 'Start menu · A select · B back · LB rise · RB drop · LT fuel · RT help',
    '左搖桿': 'Left stick', 'LB 至 RT': 'LB–RT', '升高': 'Rise', '落低': 'Drop', '救命': 'Help',
    'Start 接返': 'Start to rejoin', '掟': 'Toss', '鉤取': 'Hook target', '鉤': 'Hook',
    '手掣 ': 'Pad ', '鍵盤': 'Keyboard', '斷線': 'Offline',
    '揀座位換手掣，已配對嘅會互換': 'Select a seat to assign or swap controllers.',
    ' 等緊手掣，撳 Start 接返': ' disconnected. Press Start to rejoin.',
    '呢位隊友需要手掣，請用另一支。B 取消': 'That player needs a pad. Use another pad or press B to cancel.',
    '已經有 4 個玩家喇': 'All four seats are taken.',
    '重新連線失敗，請再入房或者撳「自己開波」。': 'Reconnect failed. Rejoin the room or play solo.',
    '連唔到線，試下轉網絡再入房，或者撳「自己開波」。': 'Try another connection or play solo.',
    '一籃子麻煩': 'Basket of Trouble',
    '1 至 4 人合作。冇軚盤，只可以升降搵風。鉤貨、送貨，唔好俾風暴追到。': '1–4 players. No steering wheel! Rise or drop to catch the wind. Hook parcels, make deliveries and outrun the storm.',
    '遊戲畫面': 'Balloon flight', '你嘅名': 'Your name', '房號': 'Room code', '4 位房號': 'Room code',
    '柴犬': 'Shiba', '貓': 'Cat', '青蛙': 'Frog', '企鵝': 'Penguin',
    '飛行員': 'Pilot', '阿笠': 'Cap', '饅頭': 'Bun', '豆豉': 'Bean',
    '開房同朋友玩': 'Host a room', '入房': 'Join', '自己開波': 'Play solo', '電腦隊友：': 'Bots: ',
    '草原郵路': 'Prairie Post', '學識睇風同送貨': 'Learn the winds and deliver parcels.',
    '風車谷': 'Wind Vale', '踩兩邊風車泵補充燃料': 'Step on both pumps to refuel.',
    '山羊嶺': 'Goat Ridge', '高山、山羊同風車泵': 'Peaks, goats and fuel pumps.',
    '雷雲海': 'Storm Sea', '先噴火再放氣，開防雷罩': 'Burn then vent to block lightning.',
    '火山夜航': 'Lava Night', '防雷接力、風車泵同火山石': 'Shields, pumps and lava rocks.',
    '無盡旅程': 'Endless', '交替挑戰，睇下飛到幾遠': 'How far can you fly as jobs change?', '無盡': 'No finish',
    '風車泵': 'Fuel pumps', '分踩兩邊，亦可輪流踩': 'Step on both, even in turn',
    '防雷接力': 'Shield relay', '先噴火，停火後再放氣': 'Burn, release, then vent',
    '前面有山': 'Peak ahead', '提早升高，留人入煤': 'Rise early. Keep refuelling',
    '前面有雷雲': 'Storm cloud ahead', '睇右邊風向表換風層': 'Check winds on the right',
    '火山石': 'Lava rocks', '留人空手，射鉤打碎落石': 'Free hands? Hook a rock!',
    '海鷗飛近': 'Gull incoming', '射鉤趕走，穿窿就跳上去補': 'Hook gulls. Jump to patch',
    '左邊漏氣': 'Left tear', '右邊漏氣': 'Right tear',
    '左邊漏氣 · 補窿減慢下墜': 'Left tear · Patch to slow fall',
    '右邊漏氣 · 補窿減慢下墜': 'Right tear · Patch to slow fall',
    '先放低山羊，先至跳得高': 'Drop goat to jump higher',
    '㩒住跳上左板，再㩒住補窿': 'Hold jump left. Hold patch',
    '㩒住跳上右板，再㩒住補窿': 'Hold jump right. Hold patch',
    '跳上左邊木板，㩒住補窿': 'Jump left. Hold to patch',
    '跳上右邊木板，㩒住補窿': 'Jump right. Hold to patch',
    '㩒住補窿減慢下墜': 'Hold to patch and slow fall',
    '打碎咗！': 'Rock smashed!', '風車泵 +{n} 燃料': 'Pump +{n} fuel',
    '燃料已滿！': 'Fuel full!', '防雷罩開咗！': 'Shield on!', '防雷罩  ': 'Shield  ', ' 秒': 's',
    '踩兩邊地板補煤': 'Step on both pads', '接力開防雷罩': 'Shield relay',
    '鬆開爐火再放氣': 'Stop burning, vent', '停放氣，先噴火': 'Stop venting, burn',
    '完成 ✓': 'Done ✓', '◀ 左邊': '◀ Left', '右邊 ▶': 'Right ▶',
    '① 中間噴火': '① Burn mid', '② 左邊放氣': '② Vent left',
    '最遠 ': 'Best: ', ' 米': ' m',
    '開緊房…': 'Opening room…', '搵緊間房…': 'Finding room…',
    '連唔到線。要用 Claude 帳戶登入，同埋俾人邀請咗入呢個頁面，先可以開房或者入房。': 'Sign in to Claude and request an invite to this page to host or join.',
    '連唔到線，檢查下網絡再試。': 'Check your connection and try again.',
    '間房滿咗喇（最多 4 個人）。': 'Room full (4 players).',
    '連線出錯，再試一次。': 'Connection failed. Try again.',
    '房號係 4 個字。': 'Enter a 4-character room code.',
    '等緊房主同步…': 'Waiting for host sync…',
    '斷咗線，重新連緊…': 'Reconnecting…', '房主走咗，由你接手，繼續飛！': 'Host left. You’re in charge!',
    ' 上咗嚟！': ' joined!', ' 走咗': ' left.', '抄低邀請': 'Copy invite',
    '抄咗，貼俾朋友就得': 'Invite copied. Share it with friends!', '抄唔到，房號係 ': 'Copy failed. Room code: ',
    '朋友開同一個頁面，喺首頁撳你間房，或者輸入房號。': 'Friends can select your room on this page or enter the code.',
    '將連結傳俾朋友，撳入去就會直接入房。': 'Share the link so friends can join directly.',
    '電腦': 'Bot', '你': 'You', '房主': 'Host', '踢走': 'Remove', '加電腦隊友': 'Add bot', '起飛！': 'Take off!',
    '等房主揀關同起飛。你可以喺個籃度行吓跳吓先。': 'Waiting for the host to launch. Try walking and jumping in the basket!',
    '離開': 'Leave', '選單': 'Menu', '點玩': 'How to play', '繼續玩': 'Resume', '離開呢局': 'Leave game',
    '聲音設定': 'Audio settings', '音樂': 'Music', '音效': 'Effects', '聲音：': 'Sound: ', '開': 'On', '熄': 'Off',
    '連線中，開選單唔會暫停！': 'Online game stays live while this menu is open!',
    '打橫部電話會好玩啲': 'Rotate your phone for a wider view.',
    '左': 'Left', '右': 'Right', '左／右': 'Left / Right', '落': 'Drop', '跳': 'Jump', '用': 'Use', '鉤／掟': 'Hook/Toss',
    '1 升高': '1 Rise', '2 落低': '2 Drop', '3 入煤': '3 Fuel', '4 救命': '4 Help',
    '升高啲！': 'Up!', '落低啲！': 'Down!', '入煤呀！': 'Fuel!', '救命呀！': 'Help!', '收到！': 'Got it!',
    'F 或 E': 'F / E', 'W 或 Space': 'W / Space', '左鍵或 J': 'Click / J', '1 至 4': '1–4', '下方指令': 'Calls',
    '行。所有人嘅重量都會令個籃傾側': 'Walk. Everyone’s weight tilts the basket.',
    '跳。補窿要跳上兩邊木板': 'Jump onto a side platform to reach a tear.',
    '由木板跳返落嚟': 'Drop from a platform.',
    '射鉤攞嘢、打海鷗。手上有嘢就係掟出去': 'Hook cargo or hit gulls. Toss what you carry.',
    '執嘢、入煤、拉隊友。㩒住就係噴火、放氣、補窿': 'Pick up, load coal or rescue. Hold to burn, vent or patch.',
    '嗌隊友': 'Call your crew.',
    '到埗喇！': 'Made it!', '旅程完結': 'Journey over', '冧籃喇…': 'Basket down!',
    '下一關': 'Next route', '再嚟一次': 'Fly again', '返去房間': 'Back to room', '等房主決定下一步。': 'Waiting for the host.',
    '噴火秒': 'Burn (s)', '鉤中': 'Hooks', '送貨': 'Points', '救人': 'Saves', '跌落': 'Falls',
    '撞山': 'Hit a mountain', '落得太快，跌親': 'Hard landing', '拖地拖爛個籃': 'Dragged along the ground',
    '俾風暴吞咗': 'Caught in the storm', '俾雷劈': 'Struck by lightning', '俾火山石打中': 'Hit by lava rock',
    '撞壞咗個籃': 'Basket wrecked', ' 新紀錄！': ' New record!',
    '㩒住補窿': 'Hold to patch', '入煤': 'Load coal', '㩒住噴火升高': 'Hold to rise', '冇煤喇！': 'Out of fuel!',
    '執煤': 'Grab coal', '執包裹': 'Grab parcel', '抱起隻羊': 'Grab goat', '執起': 'Pick up', '㩒住放氣下降': 'Hold to vent', '放低': 'Put down',
    '+{n} 燃料': '+{n} fuel', '遠射入爐！': 'Coal shot!', '接到！': 'Nice catch!', '個籃補返好 +22': 'Basket +22',
    '走啦！': 'Shoo!', '穿窿喇！跳上去補': 'Tear! Jump up to patch', '補好！': 'Patched!',
    '砰！撞山喇': 'Hit a peak!', '砰！落得太快': 'Hard landing!', '劈中喇！快啲離開黑雲': 'Zap! Leave the cloud!',
    '山羊送到農場！+3': 'Goat delivered! +3', '送到！+1': 'Delivered! +1', '咩～': 'Baaa!', '頂你！': 'Headbutt!',
    '拉返上嚟！': 'Rescued!', '左邊跌咗出去！': 'Overboard on the left!', '右邊跌咗出去！': 'Overboard on the right!',
    '秒爬返': 's', ' 你': ' You', '終點': 'Finish', '▼ 村莊喺下面 ▼': '▼ Village below ▼', '掟得！': 'Toss!',
    '個籃 ': 'Hull ', '燃料 ': 'Fuel ', '▲噴火': '▲Burn', '▼放氣': '▼Vent',
    '風暴就喺後面！': 'Storm closing in!', '而家': 'Now', '前面': 'Next', '雷雲': 'Storm', '有山': 'Peak'
  };
  let english = false;
  try { english = localStorage.getItem('basket.language') === 'en'; } catch {}
  const t = key => english && Object.hasOwn(en, key) ? en[key] : key;
  const name = player => player.bot ? t(player.n) : player.n;
  function action(W, ctx) {
    if (english && ctx.k === 'pull') return 'Rescue ' + (W.P[ctx.q] ? name(W.P[ctx.q]) : 'crew');
    return t(ctx.t);
  }
  function notice(message) {
    if (!english) return message;
    return t(message).replace(/^(P[1-4]) 手掣斷線，撳 Start 接返$/, '$1 disconnected. Press Start to rejoin.')
      .replace(/^(P[1-4]) 手掣接返喇$/, '$1 reconnected!');
  }
  function result(W, goals, distance) {
    if (W.ph !== 'win') return t(W.why || '撞壞咗個籃') + '. Score: ' + W.score + ' · ' + distance + ' m.';
    const goal = W.stars < 3 ? goals[W.stars] + ' points for ' + (W.stars + 1) + ' stars.' : 'All stars!';
    return 'Score: ' + W.score + ' · ' + Math.round(W.go) + ' s. ' + goal;
  }
  // Bind only original markup once, before player names or room codes enter the DOM.
  const bindings = [];
  const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const node = nodes.currentNode, source = node.data;
    if (Object.hasOwn(en, source)) bindings.push(() => { node.data = t(source); });
  }
  for (const node of document.querySelectorAll('[aria-label],[placeholder],[data-pad]')) {
    for (const attr of ['aria-label', 'placeholder', 'data-pad']) {
      const source = node.getAttribute(attr);
      if (source) bindings.push(() => node.setAttribute(attr, t(source)));
    }
  }
  function apply() {
    document.documentElement.lang = english ? 'en' : 'zh-HK';
    document.title = t('一籃子麻煩');
    for (const update of bindings) update();
    for (const button of document.querySelectorAll('.language')) {
      button.textContent = english ? '繁中' : 'English';
      button.lang = english ? 'zh-HK' : 'en';
      button.setAttribute('aria-label', english ? '切換至繁體中文' : 'Switch to English');
    }
  }
  apply();
  return { t, action, result, name, notice, get en() { return english; }, switchLanguage() {
    english = !english;
    try { localStorage.setItem('basket.language', english ? 'en' : 'zh-HK'); } catch {}
    apply();
  }};
})();
