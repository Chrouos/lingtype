# 開發

前端是不需要建置的 ES modules，後端是 Python 標準函式庫的 HTTP 伺服器加 SQLite。

## 測試

```sh
node --test test/*.test.mjs
PYTHONPATH=.deps python3 -m unittest discover -s test -p 'test_*.py'
```

瀏覽器測試需要 Node.js 22 以上和 Chrome 或 Chromium。執行全部：

```sh
node test/run-checks.mjs
```

它會並行執行 `test/` 中檔名有 `browser` 的 `.mjs` 檔，每個檔案各用一個全新的伺服器和資料目錄。加上部分檔名就只跑符合的測試，例如 `node test/run-checks.mjs notebook epub`。用 `--jobs=2` 可以調整並行數。失敗時會顯示紀錄檔的位置。

要對著正在執行的伺服器單獨跑一個測試時，請指定網址：

```sh
LINGTYPE_URL=http://127.0.0.1:8765/ node test/night-browser.mjs
```

部分測試會分享書和留言，所以請不要對著正式的伺服器執行。

測試使用暫存的瀏覽器資料，不會動到你自己的。截圖存在 `.taste-skill/`。

| 變數 | 用途 |
|---|---|
| `LINGTYPE_SKIP_NETWORK` | 設為 `1` 時，`browser-e2e.mjs` 略過 YouTube 匯入。`run-checks.mjs` 預設為 `1` |
| `PYTHON` | 指定 `run-checks.mjs` 啟動伺服器用的 Python。預設會找安裝 `.deps` 的那個版本 |
| `CHROME_PATH` | Chrome 不在一般安裝位置時，指定執行檔 |
| `LINGTYPE_SHOTS`、`HOME_SHOTS`、`NIGHT_SHOTS` | 指定部分測試的截圖資料夾 |
| `LINGTYPE_ARXIV`、`LINGTYPE_PDF` | `paper-browser.mjs` 使用的論文和 PDF |

推送到 `main` 和開 PR 時，`.github/workflows/test.yml` 會在 GitHub 上執行單元測試和大部分瀏覽器測試。GitHub 的機器沒有顯示卡，所以用 `--no-3d` 略過 3D 場景的測試，名單在 `test/run-checks.mjs` 的 `NEEDS_3D`。改動場景時，請在自己的電腦上執行全部測試。

## 程式結構

| 檔案 | 內容 |
|---|---|
| `server.py` | HTTP 路由、連線限制和安全標頭 |
| `public_library.py` | 公開的書、留言、排行和客廳的 SQLite 儲存 |
| `places.py` | 座位、散步的人、位置和說的話，只存在記憶體 |
| `margin.py` | 頁邊記號、理解、本週共讀，以及內建短文的副本 |
| `relay.py` | 打字接力：從書裡取句子、輪到誰、誰離開 |
| `rounds.py` | 同桌和三個句子遊戲：一輪的步驟、等候時間、誰看得到什麼 |
| `boards.py` | 五子棋、黑白棋和西洋棋的規則，不讀寫任何東西 |
| `tables.py` | 棋桌：誰坐下、輪到誰、期限和觀戰，存在 `tables.db` |
| `importers.py`、`arxiv_import.py` | 把檔案、網頁、字幕和論文轉成文字 |
| `translate.py` | 免費翻譯服務的備援順序 |
| `site/app.mjs` | 頁面進入點，連接其他模組 |
| `site/trail.mjs` | 瀏覽器上一頁和下一頁走的步數 |
| `site/home.mjs`、`site/house.mjs`、`site/grounds.mjs` | 世界的物件、小屋和其他地點 |
| `site/lands.mjs` | 棋盤涼亭、夜行列車和夜市的外觀、座位、燈光，以及可以點的東西在哪裡 |
| `site/signs.mjs` | 夜市的招牌、站牌的字和棋桌的座位，不需要 3D |
| `site/footing.mjs` | 哪裡可以走，以及繞過東西的路 |
| `site/studying.mjs` | 自習時可以做的事、心情，以及大家共用的專注時鐘。事情和心情的清單要和 `places.py` 一致，`test/studying.test.mjs` 會核對 |
| `site/level.mjs` | 等級，由賺過的所有錢幣算出 |
| `site/daylight.mjs` | 世界的日夜：一小時一天，只看時鐘，所以大家一樣 |
| `site/tags.mjs` | 頭上名牌的排列、人多時輪流顯示，以及路上的人不要站在同一點 |
| `site/company.mjs` | 和伺服器同步附近的人、位置和說的話 |
| `site/relay.mjs` | 打字接力的面板和輸入 |
| `site/together.mjs`、`site/together-words.mjs`、`site/together.css` | 同桌和句子遊戲的面板、三種語言的文字、樣式 |
| `site/rounds.mjs` | 一個人玩的一輪，步驟和 `rounds.py` 相同 |
| `site/picking.mjs` | 把書分成幾段，並從中選出要問的句子、空格和順序 |
| `site/queues.mjs` | 「故事排隊」備用的句子，由人從短篇裡挑出，順序只有一種。改動短篇後，`test/rounds.test.mjs` 會數還剩幾組 |
| `site/together-books.mjs` | 同桌和書架之間：接著讀哪裡、收下什麼、讀到哪裡 |
| `site/boards.mjs` | 和 `boards.py` 相同的規則，用來標出能下的位置和單人下棋 |
| `site/tables.mjs`、`site/boardview.mjs`、`site/tables.css` | 棋桌的視窗，以及能用滑鼠、手指和鍵盤操作的棋盤 |
| `site/rivals.mjs` | 會下棋的鎮民。分成很多小步思考，不讓頁面停住 |
| `site/margin.mjs`、`site/margin-page.mjs`、`site/margin-words.mjs`、`site/margin.css` | 頁邊記號：儲存和補送、畫面、三種語言的文字、樣式 |
| `site/week.mjs` | 本週共讀的那一行，以及讀完了哪一份 |
| `site/purse.mjs`、`site/shop.mjs` | 錢幣、商品價格和商城 |
| `site/pixels.mjs` | 選單和名牌上的像素圖示 |
| `site/public-shelf.mjs` | 圖書館的書架、書頁、按讚和留言 |
| `site/village.mjs` | 鎮民說的話、書中人物的簽名，以及和書中人物的單人接力 |
| `site/people.mjs`、`site/faces.mjs` | 人物的外觀，以及不載入 3D 就能畫的小頭像 |
| `site/covers.mjs` | 沒有封面圖的書所用的像素插畫 |
| `site/atmosphere.mjs`、`site/sound.mjs`、`site/voice.mjs` | 氛圍面板、音效和英文朗讀 |
| `site/moment.mjs`、`site/cast.mjs` | 書中人物、讀者的 NPC 和現在的天氣 |
| `site/weather.mjs`、`site/cubes.mjs` | 空中的天氣，以及地面的積雪、積水和落花 |
| `site/decor.mjs` | 油漆、掛畫、每件家具的收放和配色、每個位置的擺設，以及小屋的範圍（`HOUSE`、`GARDEN`）和大家具。大家具存在 `room.den`，只留在瀏覽器，不送到伺服器 |
| `site/night.mjs`、`site/recall.mjs` | 夜讀和靠記憶複習 |
| `site/veil.mjs` | 譯文什麼時候出現 |
| `site/lookup.mjs` | 閱讀時查單字和片語的小卡 |
| `site/meet.mjs` | 看英文選字義的卡片，以及怎麼挑錯的選項 |
| `site/useful.mjs`、`site/frequency.mjs` | 哪些單字值得學；字表由 `build_library.py --words` 產生 |
| `measure.py`、`site/measure.mjs` | 文章有多難，以及每 100 字有幾個生字；`site/ranks.mjs` 是按常見程度排好的 5,000 個字 |
| `site/bridge.mjs`、`site/way.mjs`、`site/word-check.mjs` | 從短文到整本書的下一本、生字數和字彙檢查；文字在 `site/bridge-words.mjs`，樣式在 `site/bridge.css` |
| `site/glossary.mjs`、`site/glossary-tales.mjs` | 人工寫的單字解釋 |
| `site/sentences.mjs`、`site/typing.mjs` | 打字判定和成績 |
| `site/storage.mjs`、`site/backup.mjs` | IndexedDB、localStorage 和備份 |

不容易從單一檔案看出的規則：

- 棋的規則有 Python 和 JavaScript 兩份。改一份就要改另一份，`test/test_boards.py` 會用隨機棋局比對。設定 `LINGTYPE_PERFT=1` 會多算幾層西洋棋的走法數。
- 伺服器只存棋步，每次都從頭重算棋盤。每個動作要附上看到的 `version`，過期的動作不會改變任何東西。
- 不能打的公式在文字中是一個私用區字元 `U+E000+n`，對應 `lesson.formulas[n]`。游標會跳過它，不計分。
- 一般鍵盤打不出的字元（例如 `£`、`æ`）也會跳過，不計分；有重音的字母打原本的字母就算對。文字本身不改，因為進度、翻譯和排行都靠原文對應。規則在 `site/sentences.mjs` 的 `keyFor`。
- 頁邊記號以整節的第幾句，加上句子的 FNV-1a 雜湊認出句子。`margin.py` 和 `site/margin.mjs` 的算法必須相同，`test/margin.test.mjs` 會核對。伺服器只收在書裡找得到的句子。書改過而找不到句子時，記號就不顯示。
- `measure.py` 和 `site/measure.mjs` 的算法必須相同，`test/measure.test.mjs` 會核對。難度是「只認識最常見 1,000 個字的人，每 100 字遇到幾個不同的生字」加上句長的三分之一；長書只抽樣 12 段。伺服器把結果存在 `books.measure`，字表或算法改變後，下次啟動會重算。
- 新讀者依序讀的書列在 `public_library.py` 的 `PATH`。分類是 `tales` 的短篇集不會排進本週共讀。
- `margin.py` 的 `STORIES` 必須和 `site/data.mjs` 的內建短文相同，`test/test_margin.py` 會核對。
- 同桌和句子遊戲的題目由開桌的頁面選，因為切句子的程式只有 JavaScript 那一份；`rounds.py` 核對每一句都照順序在那本公開的書裡，才開桌。
- 一桌的狀態有 `step`（第幾步）和 `version`（有沒有變）。動作附上 `step`，晚到的動作不算。輪到大家一起看的步驟，伺服器才會送出別人的選擇、寫的話和答案。
- 「找出這一句」的意思由各自的頁面翻譯：頁面送出所有選項的譯文，伺服器只還給它要找的那一句，所以伺服器不用翻譯，加入的人在揭曉前也拿不到答案。
- 「聽了再補」用裝置上的語音，所以按下「聽這一句」後，那一句的文字會送到那一格主人的瀏覽器，用開發者工具看得到。
- 單獨一人、書不是公開的，或伺服器連不上時，一輪由 `site/rounds.mjs` 在頁面上進行。`test/rounds.test.mjs` 和 `test/test_rounds.py` 各自核對兩邊的步驟。
- 匯入的 PDF 原檔存在 IndexedDB，顯示到某一頁時才用 pdf.js 繪製。練習冊和公開分享不包含 PDF 頁面。
- 內容安全政策只允許本站的程式。`index.html` 的 import map 改動後，伺服器會自動更新雜湊值。
- 新地點要同時加進 `site/grounds.mjs` 的 `PLACES`、`site/home.mjs` 的 `PLACES` 和 `AT`、`places.py` 的 `PUBLIC`。`test/lands.test.mjs` 會核對島和橋沒有互相重疊，也會核對有屋頂的地點沒有超過 `site/cubes.mjs` 的 `DRY`。
- 夜市的招牌每行是英文、中文、日文、韓文。改英文時，三種意思要一起改。
- 列車的班次由 `rideOf()` 算出，同一班的人 `number` 相同。棋桌的編號是 `table:0` 到 `table:4`，座位在 `TABLES`，兩個一組，`places.py` 用 `seat ^ 1` 找對面的人。
- 坐在涼亭時，`sync` 會帶上桌上那盤棋的桌號（`board`，和鎮民下則是 `town`）。伺服器查過才告訴別人，用連結開的桌子不說。`Places.sync` 要在拿到自己的鎖之前問 `Tables`，否則會互相等待。
- 認得字義和拼得出來分開記錄。`lingtype-notebook` 的 `recognised`、`metAt`、`metDue`、`metIntervalDays` 是認得，`recalled`、`reviewDue`、`reviewIntervalDays` 是拼出來。同一天答對兩次只算一次。
- 按「早就知道了」的字，在單字本裡的記在該筆的 `known`，其他的存在 `lingtype-known`。
- `site/moment.mjs` 中書中人物說的話必須是隨附書的原句，`test/moment.test.mjs` 會核對。

## 重建圖書館

增減書目時，編輯 `build_library.py` 後執行：

```sh
PYTHONPATH=.deps python3 build_library.py
```

後面加上書名代號，就只重建那幾本。小說有增減時，再執行 `python3 build_library.py --words` 重算常用字；`test/test_words.py` 會核對字表是不是最新的。小說來自 Project Gutenberg。短篇集寫在 `COLLECTIONS`，掃描的錯字寫在 `MENDED`；來源改了而找不到要改的字時，腳本會停下來。論文只收 CC BY 或 CC0，腳本會先檢查 arXiv 頁面上的授權。

`python3 build_library.py --ranks` 會重算 `site/ranks.mjs`，要多下載約 20 本書來數字。設定 `GUTENBERG_CACHE` 為一個資料夾，下載過的書就不會再下載。

伺服器下次啟動時會用新檔案取代舊文字，並保留按讚、留言和排行。
