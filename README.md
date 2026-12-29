# 一籃子麻煩

1 至 4 人熱氣球合作網頁遊戲。冇軚盤，只可以升降搵風；鉤貨、送貨，唔好俾風暴追到。

純靜態網頁，唔使 build。本機試玩：`npx serve .`，加 `?net=local` 可以用同一個瀏覽器嘅幾個分頁測試連線。

- `sim.js`：遊戲規則同電腦隊友
- `net.js`：連線（公開網站用 PeerJS / WebRTC）
- `render.js`：畫面，`audio.js`：聲音，`main.js`：操作、房間、選單

`vendor/peerjs.min.js` 係 [PeerJS](https://github.com/peers/peerjs)，MIT 授權。
