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
