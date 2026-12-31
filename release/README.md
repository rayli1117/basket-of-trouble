# 發行前核對

**只供內部測試。公開發行待審。** 基準為 `ba27defda7b6febb6f3ba973cc2b75af6ec5f45c`，桌面版 0.1.0、Electron 45.8.3 x64。每次換版都要記錄新的 commit、成品雜湊與測試環境。此目錄不進入遊戲封裝。

1. 內容負責人先看[來源與權利台帳](RIGHTS.md)，在私有紀錄補齊作者確認與使用範圍。
2. 建置人核對下列來源和成品，再把同一套成品交給測試人員。
3. 測試人員依[驗收矩陣](ACCEPTANCE.md)記錄每個平台的結果。商店負責人按同頁的 Valve 官方連結重查要求，僅列出已在送審版成立的功能。

## 重做檢查

在專案根目錄使用 Node.js 20+ 和 Python 3.11+。以下檢查不需要網絡，不會開遊戲。第一條列出本次核對的協定資源順序及來源 SHA-256，即使未建置也可執行。

```sh
python3 -B release/check.py
python3 -B -m unittest release.test_check
python3 -B -m unittest discover -s desktop
node --test tests/*.test.cjs
```

按[桌面建置說明](../desktop/README.md)準備官方 ZIP。以下命令假設快取齊全、目標目錄尚未存在。重建請另用乾淨工作目錄，保留上一份作比對。僅驗一個平台時可只傳一個 `--target`。

```sh
python3 desktop/build.py linux --offline
python3 desktop/build.py win32 --offline
python3 -B release/check.py --target linux --target win32
```

## 新增遊戲腳本

由維護者審查來源與權利後，按載入順序把一般腳本加入 [desktop/build.py](../desktop/build.py) 的 `SCRIPTS` 和 [index.html](../index.html)。延遲載入的依賴放入 `LAZY`。同步補上權利台帳和測試。稽核使用這兩個核准清單，先檢查名稱與大小寫重複，再要求 HTML 所有腳本及順序相符。只把檔案放在目錄中，或只改成品 `resources.json`，不會取得核准。審查清單與建置腳本本身的變更仍需人工把關。

檢查程式只讀取來源、快取和未簽署目錄。它會比對指定遊戲檔案、腳本順序、移除字型連結後的 HTML、協定清單、入口、授權檔及來源說明，依釘選 ZIP 重算執行環境內各檔案的 SHA-256，拒絕缺檔、額外檔案、符號連結或內容不符。即使一起刪除 `input.js` 和引用標籤也會失敗。Linux 另查啟動檔執行位元。失敗時保留該成品，查明來源差異後重建，勿只改 manifest。

## 指定版本的重建紀錄

下表只對應頁首的 commit，後續新增模組時以當次檢查輸出另存新紀錄。

| 基準平台 | 檔案數（不含 manifest） | manifest.json SHA-256 |
|---|---:|---|
| Linux | 90 | `a281dfd829d2f77ebfc470ed6ae0716a17c76e953e7e5660aa2b2d94ae172cd5` |
| Windows | 91 | `a38f60db2c13b30b8588db6db7adc911fb681ed7c513934b47f15209f3aa6858` |

以上為 Linux x64 上離線重建的結果。若更改版本、來源、授權文字或建置方式，先審查變更及新增資產，再更新基準。工具信任本次受審來源和建置腳本，無法認證作者、判定授權、偵測所有機密或動態下載。簽署後的執行檔需另存最終雜湊並重測。時間戳、完整權限和原生相容性另驗。

請只提交可公開的摘要和必要授權文字。不要提交快取、成品、憑證、合約、聯絡資料、AI 工作階段、房號、原始網絡紀錄、存檔或未去識別化的測試資料。
