# 一籃子麻煩桌面版

從專案根目錄執行。原有網頁入口不變。此版本為未簽署的可攜目錄，供內部測試。請保留整個目錄及授權檔。

## 建置

需要 Python 3.11 以上與 curl。建議在 Linux x64 上建置兩種目標，保留 Linux 執行權限。使用相同來源檔案與釘選的執行環境，重建後可比對 manifest.json 各檔案的 SHA-256。時間戳與作業系統權限不在雜湊範圍內。

```sh
python3 desktop/build.py linux
python3 desktop/build.py win32
```

首次建置會從 Electron 官方 GitHub Release 下載目標 ZIP，驗證 SHA-256 後解壓。已備妥 desktop/.cache 內對應 ZIP 時，可在命令末尾加上 `--offline` 禁止下載。重建前請先移走舊的目標目錄，工具會拒絕覆寫。更新 Electron 時一起核對版本、兩個平台的官方雜湊與 [SOURCES.md](SOURCES.md)，重新測試，並定期檢查上游安全更新。

| 平台 | 啟動檔 |
| --- | --- |
| Linux x64 | `desktop/dist/BasketOfTrouble-linux-x64/BasketOfTrouble` |
| Windows x64 | `desktop/dist/BasketOfTrouble-win32-x64/BasketOfTrouble.exe` |

Linux 需要圖形環境、Chromium 所需系統函式庫、可用的使用者命名空間沙箱，以及繁體中文字型。使用一般使用者執行。若系統政策禁止沙箱，請改用支援的測試主機。Windows 交叉建置後仍須原生驗證。公開發行前另需審核授權、品牌資訊、簽署與平台相容性。

## 資源驗證

建置前會檢查網頁腳本順序與檔案是否齊全。新增一般腳本時，請同步更新 `desktop/build.py` 的 `SCRIPTS`。同機合作版本有 `input.js` 時，網頁也必須在 `main.js` 前載入它。動態載入的 PeerJS 列在 `LAZY`。建置程式用同一份清單複製檔案並產生 `resources/app/resources.json`，桌面協定只提供清單中的遊戲資源。授權檔與程式設定不對網頁開放。

執行 `python3 -m unittest discover -s desktop` 即可離線測試資源檢查，無需下載 Electron。

## 離線與安全

選「自己開波」即可離線遊玩。桌面副本移除外部字型連結並停用拼字字典下載。名稱、角色、關卡、星數、最遠距離及音效沿用遊戲本身的 localStorage，存於 Electron 預設使用者資料目錄下的獨立設定檔。瀏覽器存檔不會自動匯入。

採用 [Electron 的 resources/app 封裝方式](https://www.electronjs.org/docs/latest/tutorial/application-distribution)，讓兩平台共用同一版 Chromium，代價為較大的目錄。評估過的 [Tauri](https://v2.tauri.app/reference/webview-versions/) 依平台使用不同系統 WebView，需分開驗證畫布、Web Audio 與 WebRTC。

依 [Electron 安全指引](https://www.electronjs.org/docs/latest/tutorial/security) 啟用沙箱及上下文隔離，禁止渲染程序使用 Node、下載、額外權限、外部導覽與彈窗。透過[標準自訂協定](https://www.electronjs.org/docs/latest/api/protocol)提供固定資源清單並維持儲存來源。保留選用的連線房間，網頁的 HTTPS 與 WSS 只開放 0.peerjs.com。WebRTC 對等連線與 STUN/TURN 流量另計。

## 驗證

安裝選用的 Python 測試依賴 `playwright==1.62.0`。測試直接啟動成品，使用一次性設定檔及本機隨機偵錯埠，不需額外下載瀏覽器。成品一般啟動時不開偵錯埠。

```sh
python3 desktop/smoke.py desktop/dist/BasketOfTrouble-linux-x64/BasketOfTrouble
```

測試在斷網模式重新載入遊戲，確認單機、鍵盤移動、Node 隔離、外部導覽與彈窗限制。以模擬過關觸發原有存檔邏輯，完全關閉再啟動，核對名稱、角色、關卡、星數與音效。Windows 原生測試時換成上表的 exe 路徑。
