# 架設與管理

伺服器預設只聽 `127.0.0.1:8765`，其他人連不到。要公開使用，請把它放在提供 HTTPS 的反向代理後面，並設定 `LINGTYPE_TRUST_PROXY=1`。

只能執行一個伺服器程序，因為座位和同時在讀的人存在記憶體中。

## 設定

設定都用環境變數。

| 變數 | 預設 | 用途 |
|---|---|---|
| `LINGTYPE_HOST` | `127.0.0.1` | 監聽位址 |
| `LINGTYPE_PORT` | `8765` | 監聽的連接埠 |
| `LINGTYPE_DATA_DIR` | `.lingtype` | 存放 `public.db` 和 `tables.db` 的目錄 |
| `LINGTYPE_LIBRARY_DIR` | `library` | 隨附書的資料夾，設為空字串就不放隨附書 |
| `LINGTYPE_TRUST_PROXY` | 未設定 | 設為 `1` 時，從 `X-Forwarded-For` 的最後一個位址認出讀者 |
| `LINGTYPE_MAX_CONNECTIONS` | `64` | 同時處理的連線數，超過時回傳 503 |
| `LINGTYPE_MAX_LARGE_UPLOADS` | `4` | 同時處理的 2 MB 以上檔案匯入數 |
| `LINGTYPE_MAX_DOCUMENTS` | `6` | 同時處理的 2 MB 以下 PDF、DOCX 和 EPUB 匯入數，額滿時最多等 5 秒 |
| `LINGTYPE_MAX_IMPORTS` | `8` | 同時處理的網址匯入數，最多是連線數的一半 |
| `LINGTYPE_IDLE_TIMEOUT` | `15` | 閒置連線的期限（秒） |
| `LINGTYPE_HEADER_TIMEOUT` | `30` | 收完 HTTP 標頭的期限（秒） |
| `LINGTYPE_REQUEST_TIMEOUT` | `300` | 整次連線的期限（秒），慢速上傳大檔案時請提高 |

只有在前面有你自己的代理時，才能設定 `LINGTYPE_TRUST_PROXY=1`，否則讀者可以偽造位址。有代理卻沒設定時，所有讀者會被當成同一個位址，一起受到下列限制。

## 限制

- 每個位址每分鐘最多 120 次 API 請求。翻譯另計，每分鐘也是最多 120 次。座位和散步的請求另計，每分鐘最多 4,000 次，檢舉除外。
- 頁邊記號另計：每個位址每分鐘最多讀 600 次、寫 60 次，一天最多寫 3,000 次。
- 同一個 IPv6 `/64` 網段算同一個位址，檢舉也是。
- 每個位址最多佔 24 個座位，連同走路的人最多 60 人。
- 每個讀者最多同時有 2 張等人的棋桌和 6 盤棋，每個位址最多 12 張等人的棋桌，全站最多 500 張。下完的棋留 3 天。
- 公開內容最多 100 MB。SQLite 的索引不計入，所以 `public.db` 可能更大。
- 匯入網址時，伺服器直接連線，不使用系統的 HTTP proxy，也不讀取內部網路的網址。

## 翻譯

翻譯依序使用 `googletrans`、Google 的另一個網頁端點和 MyMemory，都不需要金鑰，也沒有可用性保證。拒絕請求的服務會暫停 10 分鐘。全部失敗時，改由支援 Translator API 的瀏覽器在裝置上翻譯。

伺服器在記憶體中保留最近 10,000 句譯文。

## 備份

請定期備份資料目錄中的 `public.db`。`tables.db` 只有進行中和剛下完的棋，遺失時只會少了那些棋局：

```sh
sqlite3 public.db ".backup copy.db"
```

資料庫會在新版啟動時自動升級。升級前請停止舊版伺服器並先備份。

## 處理檢舉

`moderate.py` 直接存取資料庫，請在有資料目錄存取權的機器上執行：

```sh
python3 moderate.py list-reports
python3 moderate.py list-comments 文章ID
python3 moderate.py show-comment 留言ID
python3 moderate.py remove-comment 留言ID
```

`show-book`、`remove-book`、`show-home`、`remove-home`、`show-note`、`remove-note`、`show-character` 和 `remove-character` 用法相同。移除前會先顯示內容，並要求你輸入完整 ID。資料目錄不在預設位置時，在動作前加上 `--data-dir /資料目錄`。

- 移除文章會一併刪除它的封面、留言、頁邊記號和互動紀錄。
- 頁邊的理解（`note`）被兩個不同位址檢舉後，會隱藏一天，只有寫的人看得到。要永久移除，請用 `remove-note`。
- 移除的隨附書在重新啟動後不會再出現。
- 書被檢舉後不會自動隱藏，請用 `list-reports` 查看。
- 同一個人被兩個不同位址檢舉後，名字和話會隱藏一小時。只有在他附近的人才能檢舉。
- 被隱藏的人清除瀏覽器資料後，會被當成新的讀者。目前沒有永久封鎖讀者的方法，公開前請先評估。
- NPC 被兩個不同位址檢舉後，會離開一天。要永久移除，請用 `remove-character`。
- 伺服器最多保留 2,000 筆檢舉。額滿時，先移除被檢舉最多次的對象最舊的那一筆，所以大量檢舉少數對象不會擠掉其他檢舉。
