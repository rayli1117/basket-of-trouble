# 一籃子麻煩

1 至 4 人熱氣球合作網頁遊戲。冇軚盤，只可以升降搵風；鉤貨、送貨，唔好俾風暴追到。

純靜態網頁，唔使 build。本機試玩：`npx serve .`，加 `?net=local` 可以用同一個瀏覽器嘅幾個分頁測試連線。

- `sim.js`：遊戲規則同電腦隊友
- `net.js`：連線（公開網站用 PeerJS / WebRTC）
- `render.js`：畫面，`audio.js`：聲音，`main.js`：操作、房間、選單

`vendor/peerjs.min.js` 係 [PeerJS](https://github.com/peers/peerjs)，MIT 授權。

## 救援回歸測試

- 用 Node.js 20 或以上執行 `node --test`，毋須安裝套件。
- 瀏覽器測試需要 Playwright 同 Chromium。用 `npx serve . -l 3210` 開網頁，再喺另一個終端機執行 `node tests/rescue.browser.cjs`。如要用系統嘅 Chromium，可設定 `CHROMIUM_PATH` 指向執行檔。
- 預設用兩個分頁測試本機救援，再加入第三個分頁測試同側先後跌落。要測試 WebRTC，可另外執行 `npx --package peer peerjs --port 9012 --path /basket --host 127.0.0.1`，再用 `PEER_PORT=9012 node tests/rescue.browser.cjs`。呢個測試只用本機訊號伺服器，唔會測到跨網絡連線。

## 斷線同房主接手

- 房主離開後，其他玩家會嘗試接手原有房號。新房主由最後收到嘅遊戲快照繼續，離開玩家手上嘅貨會放返喺籃入面。未同步嘅最後一刻動作可能會遺失。
- 如果見到「重新連緊」，先等遊戲自動重試。失敗會返首頁，可以再入原有房號。重新入房視為新玩家，唔保證保留原本座位。連唔到可以轉網絡，或者撳「自己開波」同電腦隊友玩。
- 公開版沿用內附 PeerJS 同原有訊號設定。房號用嚟搵人，實際遊戲資料要經 WebRTC 傳送。防火牆、NAT 或網絡限制可以令雙方搵到間房但連唔上。呢個版本冇新增 TURN 中繼服務；亦冇伺服器存檔，全部人離開後無法復原。
- `?net=local` 只限同一瀏覽器、同一網站來源嘅分頁，唔支援跨裝置。

### 連線測試

1. `node --test` 用模擬時鐘同連線測試逾時、斷線、重連、取消接手同快照。
2. 用上面嘅靜態網站同 Playwright 執行 `node tests/migration.browser.cjs`，由開房、房主離開、中途加入，玩到自然結算同再開一局。
3. 如要另外測試真實資料通道，可用上面嘅本機 PeerServer（測試版本 1.0.2），喺臨時目錄安裝 `@roamhq/wrtc@0.10.0` 同 `ws@8.23.4`，將 `NODE_PATH` 指向該目錄嘅 `node_modules`，再執行 `node tests/peer.integration.cjs`。測試使用專案內附 PeerJS 同 Node WebRTC，唔用外部 ICE 伺服器。呢個測試唔涵蓋瀏覽器權限或跨網絡 NAT。
