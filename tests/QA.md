# 本機回歸

喺 Linux x64 乾淨 checkout 根目錄執行。需要 Git、Node 24、Python 3.11 以上同支援 WebRTC 嘅 Chromium。以下依賴只需準備一次，放喺 repo 外面。已有相同套件可以直接設定環境變數。

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --no-audit --no-fund playwright@1.62.1 peer@1.0.2 @roamhq/wrtc@0.10.0 ws@8.23.4
export NODE_PATH="$deps/node_modules${NODE_PATH:+:$NODE_PATH}"
export CHROMIUM_PATH=/usr/bin/chromium
node tests/qa.cjs --smoke
node tests/qa.cjs
```

用 Playwright 已裝嘅 Chromium 可以取消設定 `CHROMIUM_PATH`。執行期間毋須下載。網頁同 PeerServer 都只聽 127.0.0.1 隨機埠，網頁用系統字體。唔需要 GitHub Actions。

- 預設跑 Node 測試、首關種子 1–100 × 1–3 個隊友 × idle/single/direct 共 900 局、桌面資源檢查同所有 `tests/*.browser.cjs`。加 `--smoke` 只將每組減至種子 1，瀏覽器仍會玩到自然結算。比較 crew 日誌嘅勝場同分數，程序只檢查完成同逾時，勝率要另外評估。
- 基準程式支援 pilot 後加 `--pilot`，以一名電腦隊友跑航線索引 1–4。舊版忽略參數會因為欠缺 pilot 證據而失敗。
- Chromium 從首頁驗證設定重載、暫停、模擬手掣同座位。migration 同 rescue 先用 BroadcastChannel，再經本機 PeerServer 跑真實 WebRTC，要求瀏覽器成功送出資料。rtc-node 另用原生 Node WebRTC。ICE 失敗或逾時要查對應日誌，唔會改用分頁模式重試。公網 NAT、實體手掣、幀率同延遲要另外量度。
- 準備好 [桌面快取](../desktop/README.md) 後加 `--packages`，用 Git 列出嘅工作樹檔案喺臨時目錄離線建置 Linux 同 Windows，核對清單、每個檔案 SHA-256 後清理。缺少 ZIP 會失敗。兩個平台嘅原生啟動另行驗證。

終端列出獨立臨時目錄，每個子程序有日誌。`report.json` 記錄 SHA、工作樹狀態、選項、耗時同結果。`chromium.log` 記錄 Playwright 同瀏覽器版本。每項子程序上限 180 秒，缺套件、測試失敗或受阻會以非零退出。只接受退出碼 0 同最後 requested 通過嘅完整報告。SKIP 項未驗證，dirty 工作樹唔代表該 SHA。保留首次失敗日誌，重跑會產生新目錄。
