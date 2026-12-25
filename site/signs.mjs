// What there is to read and to sit down to in the night market, on the night train and under the pavilion.
// Only words and numbers, so a reader whose window cannot draw the world has all of it too.
import { slotOf } from './moment.mjs';

// Every line is [English, Chinese, Japanese, Korean]. The first one is what a sign is called.
// Each sign has three texts, and the next twenty minutes bring the next one.
const NOODLES = ['Slow Noodles', '慢慢麵館', 'ゆっくり麺屋', '느긋한 국숫집'], KETTLE = ['The Quiet Kettle', '安靜的茶壺', '静かなやかん', '조용한 주전자'], FRUIT = ['Moonlight Fruit', '月光水果攤', '月あかりの果物屋', '달빛 과일 가게'];
const BOOKS = ['Second Chance Books', '再一次二手書', 'もう一度の古本屋', '두 번째 기회 헌책방'], GRILL = ['The Happy Grill', '開心烤肉攤', 'ごきげん焼き屋', '행복한 구이 가게'], LAMPS = ['Little Lamp Cart', '小小燈籠車', '小さなランプの屋台', '작은 등불 수레'];
export const NOTICES = [
  [
    [NOODLES, ['Good soup takes time.', '好湯需要時間。', 'おいしいスープには時間がかかります。', '맛있는 국물에는 시간이 필요해요.']],
    [NOODLES, ['Sorry, we are out of dumplings tonight.', '抱歉，今晚的餃子賣完了。', 'すみません、今夜は餃子が売り切れです。', '죄송합니다, 오늘 밤 만두는 다 팔렸어요.']],
    [NOODLES, ['Please wait here to be seated.', '請在這裡等候帶位。', 'お席にご案内するまで、ここでお待ちください。', '자리로 안내해 드릴 때까지 여기서 기다려 주세요.']],
  ], [
    [['Tonight\'s Soup', '今晚的湯麵', '今夜のスープ麺', '오늘 밤의 국수'], ['Beef noodle soup: $6', '牛肉湯麵：6 美元', '牛肉スープ麺：6ドル', '소고기 국수: 6달러'], ['Mushroom noodle soup: $5', '蘑菇湯麵：5 美元', 'きのこスープ麺：5ドル', '버섯 국수: 5달러'], ['Add an egg for $1.', '加蛋多 1 美元。', '卵の追加は1ドルです。', '달걀 추가는 1달러입니다.']],
    [['Choose Your Bowl', '選你的這一碗', 'お好みの一杯を', '원하는 그릇을 고르세요'], ['Small, medium or large?', '小碗、中碗還是大碗？', '小、中、大、どれにしますか？', '작은 것, 중간 것, 큰 것 중 무엇으로 할까요?'], ['Mild, hot or very hot?', '小辣、中辣還是大辣？', 'ひかえめ、辛口、激辛、どれにしますか？', '순한 맛, 매운맛, 아주 매운맛 중 무엇으로 할까요?'], ['Extra noodles are free.', '加麵不用錢。', '麺の追加は無料です。', '면 추가는 무료예요.']],
    [['Today\'s Special', '今日特餐', '本日のおすすめ', '오늘의 특선'], ['Chicken soup with rice: $5', '雞湯配飯：5 美元', 'チキンスープとごはん：5ドル', '닭고기 수프와 밥: 5달러'], ['It comes with a small salad.', '附一份小沙拉。', '小さなサラダが付きます。', '작은 샐러드가 함께 나와요.'], ['Only ten bowls left!', '只剩十碗！', '残り十杯だけです！', '열 그릇밖에 안 남았어요!']],
  ], [
    [KETTLE, ['Hot tea for cold hands.', '給冰冷雙手的熱茶。', '冷えた手に、温かいお茶を。', '차가운 손에 따뜻한 차를.']],
    [KETTLE, ['Bring your own cup and save 50 cents.', '自備杯子可省 50 美分。', 'マイカップをお持ちなら50セント引きです。', '개인 컵을 가져오시면 50센트를 아낄 수 있어요.']],
    [KETTLE, ['Buy two drinks, get one free.', '飲料買二送一。', 'ドリンクを二つ買うと、一つ無料です。', '음료 두 잔을 사면 한 잔이 무료예요.'], ['Tonight only.', '只限今晚。', '今夜限りです。', '오늘 밤만이에요.']],
  ], [
    [['Drinks', '飲料', 'お飲み物', '음료'], ['Black tea, green tea or milk tea: $3', '紅茶、綠茶或奶茶：3 美元', '紅茶、緑茶、ミルクティー：各3ドル', '홍차, 녹차, 밀크티: 각 3달러'], ['Less sugar? Just ask.', '想要少糖嗎？跟我們說一聲就好。', '甘さひかえめも、お気軽にどうぞ。', '덜 달게 드시고 싶으면 말씀만 하세요.'], ['Oat milk is 50 cents extra.', '換燕麥奶加 50 美分。', 'オーツミルクは50セント追加です。', '귀리 우유는 50센트 추가입니다.']],
    [['How Sweet?', '要多甜？', '甘さはどうしますか？', '얼마나 달게 할까요?'], ['No sugar, half sugar or full sugar.', '無糖、半糖或全糖。', '砂糖なし、半分、普通から選べます。', '무설탕, 설탕 반, 설탕 보통.'], ['With ice or without?', '要冰還是去冰？', '氷は入れますか、なしにしますか？', '얼음을 넣을까요, 뺄까요?'], ['Hot drinks take about five minutes.', '熱飲大約要等五分鐘。', '温かい飲み物は五分ほどかかります。', '따뜻한 음료는 5분쯤 걸려요.']],
    [['New This Week', '本週新品', '今週の新商品', '이번 주 새 메뉴'], ['Honey lemon tea: $4', '蜂蜜檸檬茶：4 美元', 'はちみつレモンティー：4ドル', '꿀 레몬차: 4달러'], ['It is good for a sore throat.', '喉嚨痛的時候喝很好。', 'のどが痛いときにいいですよ。', '목이 아플 때 좋아요.'], ['Not for babies under one year old.', '未滿一歲的嬰兒不能喝。', '一歳未満の赤ちゃんには飲ませないでください。', '한 살 미만의 아기에게는 먹이지 마세요.']],
  ], [
    [FRUIT, ['Picked this morning.', '今天早上現摘的。', '今朝とれたばかりです。', '오늘 아침에 땄어요.']],
    [FRUIT, ['Please do not squeeze the peaches.', '請不要捏桃子。', '桃を強く押さないでください。', '복숭아를 꾹 누르지 마세요.']],
    [FRUIT, ['Everything must go by midnight!', '午夜前全部出清！', '真夜中までに売り切ります！', '자정까지 모두 팔아요!']],
  ], [
    [['Price List', '價目表', '値段表', '가격표'], ['Apples: 3 for $2', '蘋果：3 顆 2 美元', 'りんご：3個で2ドル', '사과: 3개에 2달러'], ['Bananas: $1 a bunch', '香蕉：一串 1 美元', 'バナナ：一房1ドル', '바나나: 한 송이에 1달러'], ['Grapes: $4 a box', '葡萄：一盒 4 美元', 'ぶどう：一箱4ドル', '포도: 한 상자에 4달러']],
    [['Ripe Today', '今天剛好熟', '今日が食べごろ', '오늘 잘 익은 과일'], ['Eat the mangoes tonight.', '芒果請今晚就吃。', 'マンゴーは今夜のうちに食べてください。', '망고는 오늘 밤에 드세요.'], ['Keep the pears until Friday.', '梨子放到星期五再吃。', '洋なしは金曜日まで置いておいてください。', '배는 금요일까지 두었다가 드세요.'], ['Wash all fruit before you eat it.', '所有水果都請洗過再吃。', '果物はどれも、洗ってから食べてください。', '모든 과일은 먹기 전에 씻으세요.']],
    [['Half Price', '半價', '半額', '반값'], ['These apples look funny but taste great.', '這些蘋果長得怪，但很好吃。', '見た目は変わっていますが、味は抜群のりんごです。', '생김새는 우스워도 맛은 아주 좋은 사과예요.'], ['Ask us for a free sample.', '可以向我們要一塊免費試吃。', '無料の試食は、お声がけください。', '무료 시식은 저희에게 말씀하세요.'], ['No refunds on sale items.', '特價品不能退款。', '値引き品の返金はできません。', '할인 상품은 환불되지 않아요.']],
  ], [
    [BOOKS, ['Every book here has been loved before.', '這裡的每本書都曾有人愛過。', 'ここの本はどれも、誰かに愛されてきました。', '여기 있는 책은 모두 누군가에게 사랑받았던 책이에요.']],
    [BOOKS, ['We buy used books. Bring them in any night.', '我們收購二手書，哪天晚上帶來都可以。', '古本を買い取ります。夜ならいつでもお持ちください。', '헌책을 삽니다. 밤에는 언제든 가져오세요.']],
    [BOOKS, ['Read a page before you buy.', '買之前先讀一頁吧。', '買う前に、一ページ読んでみてください。', '사기 전에 한 쪽 읽어 보세요.']],
  ], [
    [['Take One, Leave One', '拿一本，留一本', '一冊どうぞ、一冊置いて', '한 권 가져가고, 한 권 두고 가세요'], ['Take a free book from this box.', '從這個箱子免費拿一本書。', 'この箱から無料で一冊お持ちください。', '이 상자에서 책 한 권을 무료로 가져가세요.'], ['Leave one that you have finished.', '留下一本你讀完的。', '読み終わった本を一冊置いていってください。', '다 읽은 책을 한 권 두고 가세요.'], ['Tell the next reader why you liked it.', '告訴下一位讀者你為什麼喜歡它。', '気に入った理由を、次の読者に伝えてください。', '왜 좋았는지 다음 독자에게 알려 주세요.']],
    [['Staff Picks', '店員推薦', '店員のおすすめ', '직원 추천'], ['Do you like mysteries? Try Sherlock Holmes.', '喜歡推理故事嗎？試試福爾摩斯。', 'ミステリーが好きですか？シャーロック・ホームズをどうぞ。', '추리 소설을 좋아하세요? 셜록 홈스를 읽어 보세요.'], ['Do you miss home? Try The Wizard of Oz.', '想家嗎？試試《綠野仙蹤》。', '家が恋しいですか？『オズの魔法使い』をどうぞ。', '집이 그리우세요? 『오즈의 마법사』를 읽어 보세요.'], ['Short on time? Try a fairy tale.', '時間不多嗎？試試童話。', '時間がありませんか？おとぎ話をどうぞ。', '시간이 부족하세요? 동화를 읽어 보세요.']],
    [['Book Prices', '書的價格', '本の値段', '책 가격'], ['Paperbacks are $2 each.', '平裝書每本 2 美元。', 'ペーパーバックは一冊2ドルです。', '페이퍼백은 한 권에 2달러예요.'], ['Hardcovers are $5 each.', '精裝書每本 5 美元。', 'ハードカバーは一冊5ドルです。', '양장본은 한 권에 5달러예요.'], ['Comics are on the bottom shelf.', '漫畫在最下層。', '漫画は一番下の棚にあります。', '만화책은 맨 아래 칸에 있어요.']],
  ], [
    [GRILL, ['Careful! The grill is very hot.', '小心！烤爐非常燙。', '注意！グリルはとても熱いです。', '조심하세요! 그릴이 아주 뜨거워요.']],
    [GRILL, ['Order here. Pick up on the left.', '在這裡點餐，在左邊取餐。', '注文はこちら、受け取りは左側です。', '주문은 여기서, 받는 곳은 왼쪽이에요.']],
    [GRILL, ['Back in ten minutes.', '十分鐘後回來。', '10分で戻ります。', '10분 뒤에 돌아올게요.'], ['Please don\'t feed the cat.', '請不要餵貓。', '猫にえさをあげないでください。', '고양이에게 먹이를 주지 마세요.']],
  ], [
    [['From the Grill', '現烤餐點', '焼きたてメニュー', '구이 메뉴'], ['Corn with butter: $3', '奶油玉米：3 美元', 'バターコーン：3ドル', '버터 옥수수: 3달러'], ['Two chicken skewers: $4', '雞肉串兩支：4 美元', '焼き鳥二本：4ドル', '닭꼬치 두 개: 4달러'], ['Grilled mushrooms: $3', '烤菇：3 美元', '焼ききのこ：3ドル', '버섯구이: 3달러']],
    [['Allergy Notice', '過敏原提醒', 'アレルギーのお知らせ', '알레르기 안내'], ['Our sauce contains soy, peanuts and sesame.', '我們的醬料含有大豆、花生和芝麻。', 'ソースには大豆、ピーナッツ、ごまが入っています。', '저희 소스에는 콩, 땅콩, 참깨가 들어 있어요.'], ['Do you have a food allergy?', '你對食物過敏嗎？', '食物アレルギーはありますか？', '음식 알레르기가 있으세요?'], ['Please tell us before you order.', '請在點餐前告訴我們。', 'ご注文の前にお知らせください。', '주문하기 전에 말씀해 주세요.']],
    [['Cooked to Order', '現點現做', 'ご注文を受けてから焼きます', '주문 즉시 구워요'], ['Each order takes about eight minutes.', '每份大約要等八分鐘。', '一つのご注文に八分ほどかかります。', '주문마다 8분쯤 걸려요.'], ['We will call your number.', '我們會叫你的號碼。', '番号でお呼びします。', '번호를 불러 드릴게요.'], ['Napkins are next to the salt.', '餐巾紙在鹽的旁邊。', '紙ナプキンは塩の隣にあります。', '냅킨은 소금 옆에 있어요.']],
  ], [
    [LAMPS, ['Take some light home with you.', '帶一點光回家吧。', '明かりを少し、お家に持ち帰りませんか。', '빛을 조금 집에 가져가세요.']],
    [LAMPS, ['Please ask before you touch.', '觸摸前請先問一聲。', '触る前に声をかけてください。', '만지기 전에 물어봐 주세요.']],
    [LAMPS, ['You break it, you buy it.', '打破了就要買下來。', '壊したら、お買い上げいただきます。', '깨뜨리면 사셔야 해요.']],
  ], [
    [['Lamps and Lanterns', '燈和燈籠', 'ランプとちょうちん', '램프와 등롱'], ['Paper lantern: $5', '紙燈籠：5 美元', '紙のちょうちん：5ドル', '종이 등롱: 5달러'], ['Reading lamp: $12', '閱讀燈：12 美元', '読書灯：12ドル', '독서등: 12달러'], ['Batteries are not included.', '不含電池。', '電池は別売りです。', '건전지는 들어 있지 않아요.']],
    [['Care Instructions', '使用須知', 'お取り扱いについて', '사용 시 주의 사항'], ['Keep the lamp away from water.', '燈不要碰到水。', 'ランプを水に近づけないでください。', '램프를 물에 가까이 두지 마세요.'], ['Do not cover it while it is on.', '亮著的時候不要蓋住它。', 'ついている間は覆わないでください。', '켜져 있을 때 덮지 마세요.'], ['Turn it off before you go to bed.', '睡前請關燈。', '寝る前に消してください。', '자기 전에 끄세요.']],
    [['We Can Fix It', '我們會修', '修理します', '고쳐 드려요'], ['Is your lamp broken? Bring it in.', '燈壞了嗎？拿來給我們。', 'ランプが壊れましたか？お持ちください。', '램프가 고장 났나요? 가져오세요.'], ['Most repairs take two days.', '大部分的修理要兩天。', '修理はたいてい二日かかります。', '수리는 대부분 이틀 걸려요.'], ['Pay when you pick it up.', '取件時再付錢。', 'お支払いは受け取りのときに。', '찾아가실 때 돈을 내세요.']],
  ], [
    [['Night Market', '夜市', '夜市', '야시장'], ['Open every night from sunset to midnight.', '每晚日落到午夜營業。', '毎晩、日没から真夜中まで開いています。', '매일 밤 해 질 녘부터 자정까지 열어요.'], ['Some stalls take cash only.', '有些攤位只收現金。', '現金しか使えない屋台もあります。', '현금만 받는 가게도 있어요.'], ['Please put your trash in the bins.', '垃圾請丟進垃圾桶。', 'ごみはごみ箱に入れてください。', '쓰레기는 쓰레기통에 버려 주세요.']],
    [['Please Note', '請注意', 'お知らせ', '알려 드립니다'], ['Stalls close early if it rains.', '下雨的話攤位會提早收攤。', '雨の日は屋台が早く閉まります。', '비가 오면 가게가 일찍 문을 닫아요.'], ['Children must stay with an adult.', '兒童必須有大人陪同。', 'お子さまは大人と一緒にいてください。', '어린이는 어른과 함께 있어야 해요.'], ['Dogs are welcome on a leash.', '歡迎帶狗，請繫牽繩。', 'リードを付ければ犬も歓迎です。', '목줄을 맨 강아지는 환영해요.']],
    [['This Weekend', '這個週末', '今週末', '이번 주말'], ['Live music on Saturday at 8 p.m.', '星期六晚上八點有現場音樂。', '土曜日の夜八時に生演奏があります。', '토요일 저녁 8시에 라이브 음악이 있어요.'], ['Come early to get a good seat.', '早點來才有好位子。', 'いい席を取るなら、早めにどうぞ。', '좋은 자리에 앉으려면 일찍 오세요.'], ['Entry is free for everyone.', '所有人都免費入場。', '入場はどなたも無料です。', '누구나 무료로 들어올 수 있어요.']],
  ], [
    [['Lost Cat', '尋貓啟事', '猫を探しています', '고양이를 찾습니다'], ['She is small and gray, with one white paw.', '她小小的，灰色，一隻腳掌是白的。', '小さな灰色の猫で、足先が一つだけ白いです。', '작고 회색이며 한쪽 발만 하얘요.'], ['Her name is Pepper.', '她叫胡椒。', '名前はペッパーです。', '이름은 페퍼예요.'], ['If you see her, please tell the baker.', '看到她的話，請告訴麵包師傅。', '見かけたら、パン屋さんに知らせてください。', '보시면 빵집 주인에게 알려 주세요.']],
    [['Found: One Glove', '拾獲：一隻手套', '手袋を片方拾いました', '장갑 한 짝을 주웠어요'], ['It is red wool, for the left hand.', '紅色羊毛，左手的。', '赤い毛糸の、左手用です。', '빨간 털장갑이고 왼손 거예요.'], ['It was under a table near the noodles.', '在麵攤附近的桌子底下找到的。', '麺屋の近くのテーブルの下にありました。', '국숫집 근처 탁자 밑에 있었어요.'], ['Please ask at the tea stall.', '請到茶攤詢問。', 'お茶の屋台でお尋ねください。', '차 파는 가게에 물어보세요.']],
    [['Did You Lose a Key?', '你掉了鑰匙嗎？', '鍵を落としませんでしたか？', '열쇠를 잃어버리셨나요?'], ['We found it by the fountain.', '我們在噴泉邊撿到的。', '噴水のそばで見つけました。', '분수 옆에서 주웠어요.'], ['It has a blue ribbon on it.', '上面繫著藍色緞帶。', '青いリボンが付いています。', '파란 리본이 달려 있어요.'], ['Tell us what it opens, and it is yours.', '說出它開哪裡，就還給你。', '何の鍵か教えてくだされば、お返しします。', '무엇을 여는 열쇠인지 말씀해 주시면 돌려드릴게요.']],
  ],
];
// The sign at a spot of the market right now.
export const noticeAt = (i, slot = slotOf()) => NOTICES[i][(slot + i) % NOTICES[i].length];

// What the board at the station says, for a ride as `rideOf` in moment.mjs tells it.
const some = n => `${n} minute${n === 1 ? '' : 's'}`;
export const departure = ({ riding, minutes:n }) => riding ? [`Next stop in ${some(n)}`, `${n} 分鐘後到站`, `あと${n}分で到着`, `${n}분 뒤 도착`] : [`Departs in ${some(n)}`, `${n} 分鐘後發車`, `あと${n}分で発車`, `${n}분 뒤 출발`];
export const timetable = ride => [
  ['Night Train', '夜行列車', '夜汽車', '밤 기차'], ride.riding ? ['The train is on its way.', '列車正在行駛。', '列車は走っています。', '기차가 달리고 있어요.'] : ['The train is at the station.', '列車停在車站。', '列車は駅に止まっています。', '기차가 역에 서 있어요.'], departure(ride).map((text, i) => `${text}${['.', '。', 'です。', '해요.'][i]}`),
  ['It leaves every twenty minutes.', '每二十分鐘發一班車。', '二十分ごとに発車します。', '20분마다 출발해요.'], ['You can get on or off at any time.', '隨時都可以上下車。', 'いつでも乗り降りできます。', '언제든지 타고 내릴 수 있어요.'],
];
export const signHtml = (lines, escape) => `<div class="notice" lang="en">${lines.map(([line], i) => i ? `<p>${escape(line)}</p>` : `<h2>${escape(line)}</h2>`).join('')}</div>`;

// The tables under the pavilion: what lies on each, and which two seats of the place belong to it.
export const TABLES = [{ game:'gomoku', seats:[0, 1] }, { game:'reversi', seats:[2, 3] }, { game:'chess', seats:[4, 5] }, { game:'chess', seats:[6, 7] }, { game:'gomoku', seats:[8, 9] }];
