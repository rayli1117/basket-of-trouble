# 來源與權利台帳

對應[基準版本](README.md)。下表的證據只說明檔案來源及可查到的聲明。商業發行、改作、宣傳與轉授權範圍需由權利負責人另行確認。基準根目錄沒有整款遊戲的授權檔，不能把個別依賴的 MIT 授權套到遊戲上。

## 玩家可見、可聽的內容

| 項目 | 可核對證據 | 仍需確認 |
|---|---|---|
| 名稱、角色、畫面及文字 | `render.js` 的 Canvas 繪圖（含 animal、basketBack）、`index.html` 的 CSS 與選單、`hints.js`、`main.js`、`sim.js` 的提示與關卡。另見 `bddb5b8` 的救援倒數、送貨回饋與減少動態效果。遊戲資源清單沒有獨立圖檔 | 由創作者核對角色造型、參考圖、商標、名稱、文案和翻譯來源。另列商店圖、截圖、影片和圖示的製作及宣傳權，包括執行檔預設品牌 |
| 音效和音樂 | `audio.js` 用 Web Audio 合成音調、噪音及配樂。遊戲清單沒有獨立音檔。早期提交見 `51ae1bd`、`ed656a0` | 合成方式無法證明曲作來源。請創作者確認作曲、編排、音效設計、參考材料、生成工具條款，以及遊戲和預告片的使用權。未確認前不另作配樂素材發佈 |
| 字型 | 網頁從 Google Fonts 請求 LXGW Marker Gothic。該家族有 [SIL OFL 1.1](https://github.com/google/fonts/blob/main/ofl/lxgwmarkergothic/OFL.txt)。桌面建置移除遠端樣式表，CSS 與 Canvas 仍可使用本機字型及 PingFang HK、Microsoft JhengHei 或系統後備字型 | 未隨遊戲複製這些字型。另驗離線繁中缺字及網頁第三方請求。將來若封裝字型，先核對實際檔案版本、再散布條款與所需聲明，勿直接複製作業系統字型 |
| 遊戲程式與輸入 | `sim.js`、`commands.js`、`net.js`、`main.js`、`input.js` 和桌面入口。`commands.js` 檢查客端操作的局數、座位和救援事件，見 `41eebc1`。手掣透過瀏覽器 Gamepad API 輪詢，見 `cad91f4`。本版資源未列 Steamworks SDK、手掣圖示套件或外部輸入函式庫 | 逐項確認貢獻者授權、第三方片段及修改權。如加入 SDK、品牌按鍵圖、裝置圖或平台標誌，另查使用條款 |

### 待整合項目

本頁基準未包含下列模組。若候選包的 `resources` 出現它們，請依實際提交核對新增內容與 AI 參與情況。通過資源檢查只確認打包一致性。

- `local-ui.js`（#10）提供同機座位、瞄準軌跡與操作提示。複核 Canvas 圖形、按鍵文字、裝置名稱和可能新增的圖示授權。
- `language.js`（#12）提供介面翻譯。確認譯者及工具使用範圍、字型與字詞來源，並按實際支援的介面語言測試。若同批引入混音器和新音效，重新審查 `audio.js`、畫面指示與翻譯文字。

## AI 來源與問卷交接

`51ae1bd` 與 `ed656a0` 有 Claude 共同署名，涉及畫面、音訊與程式。這是開發過程有 AI 參與的證據，無法逐件判定哪些內容由 AI 產生，也不能從沒有署名推論其他部分全為人工。這份稽核文件與檢查工具亦有 AI 協助，未放進成品。勿公開原始對話或工作階段識別碼。

- 負責人逐件核對玩家實際看到、聽到的輸出，包含由程式畫出的角色與合成聲音。記下開發時 AI 協助的具體範圍、工具版本、輸入來源、人工修改及複核。依 [Steam Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) 區分開發效率工具、隨遊戲交付的預生成內容和執行期間生成內容。未知先列待查，勿代填「沒有」。
- 基準的電腦隊友用模擬規則，`window.claude.use('room')` 是房間介面。現有遊戲路徑未見執行時呼叫生成模型的證據。若日後加入即時生成，重審輸入與輸出權利，按問卷說明如何防止違法輸出並保留測試證據。
- 私有紀錄每項填寫「資產 ID／版本雜湊、來源與權利人、第三方或 AI 參與、使用範圍與限制、證明文件位置、複核角色與日期、准用或替換決定」。證據不足時先暫緩該項對外使用。

## 隨桌面成品提供的第三方項目

版本、下載來源和固定檔名見 [SOURCES.md](../desktop/SOURCES.md) 與 [build.py](../desktop/build.py)。換版時重新比對上游壓縮檔、實際打包內容和授權全文。

| 元件 | 基準證據及交付位置 |
|---|---|
| Electron 45.8.3 x64 | 兩平台 ZIP 依 [官方 SHA-256](https://github.com/electron/electron/releases/download/v45.8.3/SHASUMS256.txt) 釘選。成品根目錄保留 Electron 的 MIT `LICENSE` 及 `LICENSES.chromium.html`。Chromium 等依賴有各自條款，仍需逐項確認是否另有提供來源等義務 |
| PeerJS 1.5.5 | `vendor/peerjs.min.js` 與 [npm 發佈包](https://registry.npmjs.org/peerjs/-/peerjs-1.5.5.tgz) 的 dist 檔逐位元相符。MIT 文字在 `resources/app/game/vendor/peerjs.LICENSE` |
| PeerJS 內含模組 | 發佈包的 source map 與 [上游 lockfile](https://github.com/peers/peerjs/blob/v1.5.5/package-lock.json) 對應 eventemitter3 4.0.7、peerjs-js-binarypack 2.1.0、sdp 3.2.0（MIT）及 webrtc-adapter 9.0.1（BSD-3-Clause）。[四份聲明](../desktop/notices/)與上述版本 npm 包授權檔一致，連同 PeerJS 聲明一併保留 |

網站另行部署時同樣檢查發佈目錄能否取得必要聲明。開源授權不涵蓋外部服務可用性或資料處理。連線前另審 PeerJS 訊號服務、WebRTC 對等連線和可能的 ICE 服務條款、網絡位址與玩家名稱等資料流、告知與留存政策。

## 僅建置或測試

Python（[PSF 等授權](https://docs.python.org/3/license.html)）、[curl](https://curl.se/docs/copyright.html)、[Node.js](https://github.com/nodejs/node/blob/main/LICENSE)、Git（GPL-2.0）由環境提供。選用的 [Playwright](https://github.com/microsoft/playwright/blob/main/LICENSE) 為 Apache-2.0，獨立測試瀏覽器另依發行版聲明。連線測試套件的 npm 授權欄位分別為 [peer 1.0.2](https://www.npmjs.com/package/peer/v/1.0.2) MIT、[@roamhq/wrtc 0.10.0](https://www.npmjs.com/package/@roamhq/wrtc/v/0.10.0) BSD-2-Clause、[ws 8.23.4](https://www.npmjs.com/package/ws/v/8.23.4) MIT。這些獨立工具未由建置腳本複製進成品。Electron 自帶的 Node 和 Chromium 仍須按執行環境審查。若另外交付測試工具、原生二進位或其依賴，需再核對其完整授權。

### 基準後新增的首頁場景

`home.js` 的風車村、郵件翼章、旗幟、田野和角色交接動作由 OpenAI Codex 協助，以 Canvas 2D 繪圖指令製作。角色、包裹、熱氣球、籃子和關卡配色沿用本專案 `render.js`。未引入外部圖檔、字型、音訊或執行時生成服務。請在發行前連同原角色與美術一併複核來源、使用範圍及 AI 問卷。前述基準成品未包含此腳本。
