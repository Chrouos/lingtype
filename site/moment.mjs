// What the world is like for twenty minutes at a time: the weather, and which people out of the books are about.
// It follows from the clock alone, so everyone who looks sees the same.
import { nightOf } from './daylight.mjs';
const SLOT = 20 * 60000;
export const slotOf = (now = Date.now()) => Math.floor(now / SLOT);
function dice(seed) { let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), a | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

const SKIES = [['clear', 40], ['rain', 14], ['snow', 14], ['petals', 12], ['fireflies', 12], ['meteors', 8]];
export function weatherOf(slot) { let left = dice(slot)() * SKIES.reduce((sum, [, weight]) => sum + weight, 0); return SKIES.find(([, weight]) => (left -= weight) < 0)?.[0] || 'clear'; }

const ALICE = 'Alice\'s Adventures in Wonderland', HOLMES = 'The Adventures of Sherlock Holmes', OZ = 'The Wonderful Wizard of Oz', PAN = 'Peter Pan', TIME = 'The Time Machine', GRIMM = 'Grimms\' Fairy Tales';
// Each says one thing, in the words of the book it comes from.
export const residents = [
  { id:'alice', title:ALICE, look:'033060', does:['think', 'book'], line:'Curiouser and curiouser!', name:['愛麗絲', 'アリス', '앨리스'], means:['越來越奇怪了！', 'ますます変だわ！', '점점 더 이상해지네!'] },
  { id:'rabbit', title:ALICE, look:'605173', does:['cheer', 'stretch'], line:'Oh dear! Oh dear! I shall be late!', name:['白兔', '白ウサギ', '흰 토끼'], means:['天啊！天啊！我要遲到了！', 'たいへんだ！たいへんだ！遅れてしまう！', '이런! 이런! 늦겠어!'] },
  { id:'hatter', title:ALICE, look:'174432', does:['tea', 'laugh'], line:'Why is a raven like a writing-desk?', name:['帽匠', '帽子屋', '모자 장수'], means:['為什麼烏鴉像一張寫字桌？', 'カラスが書き物机に似ているのはなぜ？', '까마귀는 왜 책상과 닮았을까?'] },
  { id:'hare', title:ALICE, look:'211363', does:['tea', 'dance'], line:'Take some more tea', name:['三月兔', '三月ウサギ', '3월 토끼'], means:['再多喝點茶吧', 'もっとお茶をどうぞ', '차 좀 더 들어요'] },
  { id:'duchess', title:ALICE, look:'045450', does:['wave', 'think'], line:'Everything’s got a moral, if only you can find it.', name:['公爵夫人', '公爵夫人', '공작 부인'], means:['每件事都有它的道理，只要你找得到。', 'どんなことにも教訓はあるのよ、見つけさえすれば。', '모든 일에는 교훈이 있단다, 찾아낼 수만 있다면.'] },
  { id:'king', title:ALICE, look:'165137', does:['book', 'write'], line:'Begin at the beginning', name:['紅心國王', 'ハートの王様', '하트의 왕'], means:['從開頭開始', '始めから始めなさい', '처음부터 시작하라'] },
  { id:'holmes', title:HOLMES, look:'010377', does:['think', 'write'], line:'You see, but you do not observe.', name:['福爾摩斯', 'シャーロック・ホームズ', '셜록 홈스'], means:['你在看，卻沒有觀察。', '君は見ているが、観察していない。', '자네는 보기만 할 뿐 관찰하지 않네.'] },
  { id:'watson', title:HOLMES, look:'111470', does:['write', 'book'], line:'Well, it is very ingenious', name:['華生醫師', 'ワトソン博士', '왓슨 박사'], means:['嗯，這真是巧妙', 'いや、実に見事だ', '음, 정말 기발하군'] },
  { id:'dorothy', title:OZ, look:'031005', does:['music', 'heart'], line:'There is no place like home.', name:['桃樂絲', 'ドロシー', '도로시'], means:['沒有一個地方比得上家。', 'わが家ほどいい所はないわ。', '집만 한 곳은 없어.'] },
  { id:'scarecrow', title:OZ, look:'243342', does:['think', 'dance'], line:'I am stuffed, so I have no brains at all', name:['稻草人', 'かかし', '허수아비'], means:['我是用稻草填的，所以完全沒有腦子', 'ぼくはわら詰めだから、脳みそがまるでないんだ', '나는 짚으로 채워져서 뇌가 전혀 없어'] },
  { id:'woodman', title:OZ, look:'605736', does:['heart', 'music'], line:'If I only had a heart, I should love them', name:['錫樵夫', 'ブリキの木こり', '양철 나무꾼'], means:['要是我有一顆心，我就會愛它們', '心さえあれば、好きになれるのに', '내게 심장만 있다면 그것들을 사랑할 텐데'] },
  { id:'north', title:OZ, look:'635646', does:['wave', 'tea'], line:'I am the Witch of the North.', name:['北方女巫', '北の魔女', '북쪽 마녀'], means:['我是北方的女巫。', 'わたしは北の魔女です。', '나는 북쪽의 마녀란다.'] },
  { id:'oz', title:OZ, look:'105247', does:['laugh', 'stretch'], line:'I am Oz, the Great and Terrible.', name:['奧茲', 'オズ', '오즈'], means:['我是奧茲，偉大又可怕。', '我こそは偉大にして恐ろしきオズである。', '나는 위대하고 무시무시한 오즈다.'] },
  { id:'lion', title:OZ, look:'273360', does:['sleep', 'stretch'], line:'I am terribly afraid of falling, myself', name:['膽小獅', '臆病なライオン', '겁쟁이 사자'], means:['我自己也很怕掉下去', 'ぼくだって落ちるのがひどくこわいんだ', '나도 떨어지는 게 몹시 무서워'] },
  { id:'peter', title:PAN, look:'014241', does:['cheer', 'dance'], line:'You just think lovely wonderful thoughts', name:['彼得潘', 'ピーター・パン', '피터 팬'], means:['你只要想著美好又奇妙的事', '楽しくてすてきなことを考えるだけさ', '그저 사랑스럽고 멋진 생각을 하면 돼'] },
  { id:'wendy', title:PAN, look:'021065', does:['book', 'heart'], line:'I do believe it is that Peter again!', name:['溫蒂', 'ウェンディ', '웬디'], means:['我想一定又是那個彼得！', 'きっとまたあのピーターだわ！', '분명 또 그 피터일 거예요!'] },
  { id:'smee', title:PAN, look:'215011', does:['sleep', 'laugh'], line:'Johnny’s a silent fellow', name:['史密', 'スミー', '스미'], means:['強尼是個安靜的傢伙', 'ジョニーは無口なやつで', '조니는 말이 없는 녀석이지'] },
  { id:'traveller', title:TIME, look:'115510', does:['book', 'think'], line:'There are really four dimensions', name:['時間旅人', '時間旅行者', '시간 여행자'], means:['其實有四個維度', '実は次元は四つあるのです', '사실 차원은 네 개입니다'] },
  { id:'filby', title:TIME, look:'014230', does:['cheer', 'laugh'], line:'There I object', name:['菲爾比', 'フィルビー', '필비'], means:['這點我反對', 'そこには異議がある', '그 점은 반대하네'] },
  { id:'doctor', title:TIME, look:'205570', does:['tea', 'sleep'], line:'There are balloons.', name:['醫生', '医者', '의사'], means:['還有熱氣球啊。', '気球がありますよ。', '열기구가 있지 않소.'] },
  { id:'mind', title:TIME, look:'310670', does:['write', 'think'], line:'You can move about in all directions of Space, but you cannot move about in Time.', name:['心理學家', '心理学者', '심리학자'], means:['你能在空間裡往各個方向移動，卻不能在時間裡移動。', '空間ではどの方向にも動けるが、時間の中は動き回れない。', '공간에서는 어느 방향으로든 움직일 수 있지만 시간 속에서는 움직일 수 없소.'] },
  { id:'redcap', title:GRIMM, look:'022151', does:['wave', 'music'], line:'I will be sure to take care', name:['小紅帽', '赤ずきん', '빨간 모자'], means:['我一定會小心', 'きっと気をつけるわ', '꼭 조심할게요'] },
  { id:'hansel', title:GRIMM, look:'013320', does:['stretch', 'book'], line:'We will have some of this', name:['漢賽爾', 'ヘンゼル', '헨젤'], means:['我們來吃一點這個', 'これを少し食べよう', '우리 이거 좀 먹자'] },
  { id:'tailor', title:GRIMM, look:'161542', does:['laugh', 'music'], line:'who asked you to come?', name:['小裁縫', '小さな仕立屋', '꼬마 재봉사'], means:['誰叫你們來的？', '誰が来いと言った？', '누가 너희더러 오라고 했지?'] },
];
// What some of them answer when spoken to, also in the words of their book.
export const answers = {
  alice:['Who in the world am I?', ['我到底是誰？', 'わたしはいったい誰なの？', '나는 도대체 누구지?']],
  rabbit:['Oh my ears and whiskers, how late it’s getting!', ['我的耳朵和鬍鬚啊，怎麼這麼晚了！', 'ああ耳とひげにかけて、なんて遅くなったんだ！', '내 귀와 수염이여, 이렇게 늦어지다니!']],
  hatter:['Your hair wants cutting', ['你的頭髮該剪了', '髪を切ったほうがいいね', '머리를 자를 때가 됐군']],
  hare:['Then you should say what you mean', ['那你就該把意思說清楚', 'それなら思ったとおりに言うべきだ', '그럼 뜻하는 바를 말해야지']],
  duchess:['Tut, tut, child!', ['嘖嘖，孩子！', 'ちっちっ、子どもね！', '쯧쯧, 얘야!']],
  king:['If there’s no meaning in it', ['要是這裡面沒有意思', 'もし意味がないのなら', '거기에 아무 뜻이 없다면']],
  holmes:['It is quite a three pipe problem', ['這得抽三斗菸才想得通', 'これはパイプ三服分の問題だ', '이건 파이프 세 대는 피워야 할 문제군']],
  watson:['I have no doubt that I am very stupid', ['我一定是太笨了', '僕がひどく鈍いのは間違いない', '내가 무척 둔한 게 틀림없네']],
  dorothy:['I am Dorothy, the Small and Meek.', ['我是桃樂絲，弱小又溫順。', 'わたしはドロシー、小さくておとなしい者です。', '저는 작고 온순한 도로시예요.']],
  scarecrow:['I don’t know anything.', ['我什麼都不知道。', 'ぼくは何も知らないんだ。', '나는 아무것도 몰라.']],
  woodman:['brains are not the best things in the world', ['腦子不是世上最好的東西', '脳みそが世界で一番いいものじゃない', '뇌가 세상에서 제일 좋은 건 아니야']],
  north:['I am a good witch, and the people love me.', ['我是好女巫，大家都喜歡我。', 'わたしは良い魔女で、みんなに愛されています。', '나는 착한 마녀라서 사람들이 나를 사랑한단다.']],
  oz:['I’m really a very good man', ['我其實是個很好的人', 'わたしは本当はとてもいい人間なのだ', '나는 사실 아주 좋은 사람이야']],
  lion:['I always did like flowers', ['我一直都很喜歡花', 'ぼくは昔から花が好きなんだ', '나는 늘 꽃을 좋아했어']],
  peter:['Second to the right', ['右邊第二顆', '右から二番目', '오른쪽에서 두 번째']],
  wendy:['Boy, why are you crying?', ['小男孩，你為什麼在哭？', 'ねえ、どうして泣いているの？', '얘, 왜 울고 있니?']],
  smee:['the clock will run down, and then he’ll get you.', ['等時鐘停了，他就會抓到你。', '時計が止まったら、やつに捕まりますぜ。', '시계가 멈추면 그놈이 선장님을 잡을 겁니다.']],
  traveller:['Would you like to see the Time Machine itself?', ['你想看看時光機本身嗎？', 'タイム・マシンそのものを見たいかね？', '타임머신을 직접 보고 싶소?']],
  filby:['You can show black is white by argument', ['你能用辯論把黑說成白', '議論でなら黒を白とも言える', '말로는 검은 것도 희다고 할 수 있지']],
  doctor:['Don’t you think you would attract attention?', ['你不覺得這樣會引人注意嗎？', '人目を引くとは思わないかね？', '눈에 띌 거라고 생각하지 않소?']],
  mind:['It would be remarkably convenient for the historian,', ['這對歷史學家可方便了，', '歴史家にはたいへん便利でしょうな、', '역사가에게는 무척 편리하겠군요,']],
};
// One thing to look at in each place, with a line from a book here that goes with it.
export const sights = {
  cafe:{ name:['老鋼琴', '古いピアノ', '낡은 피아노'], title:ALICE, line:'but I know I have to beat time when I learn music.', means:['可是我知道，學音樂的時候要打拍子。', 'でも、音楽を習うときは拍子を打たなくちゃいけないのは知ってるわ。', '하지만 음악을 배울 땐 박자를 쳐야 한다는 건 알아요.'] },
  classroom:{ name:['黑板', '黒板', '칠판'], title:ALICE, line:'ever so many lessons to learn!', means:['有好多好多功課要學！', '覚えなくちゃいけない勉強が山ほど！', '배워야 할 공부가 얼마나 많은지!'] },
  aquarium:{ name:['水母缸', 'くらげの水槽', '해파리 수조'], title:ALICE, line:'no wise fish would go anywhere without a porpoise.', means:['聰明的魚出門一定會帶著海豚。', '賢い魚は、イルカなしではどこへも行かないよ。', '현명한 물고기라면 돌고래 없이는 아무 데도 안 가지.'] },
  greenhouse:{ name:['噴水池', '噴水', '분수'], title:HOLMES, line:'The whole garden has already been minutely examined.', means:['整座花園都已經仔細查過了。', '庭はもうすみずみまで調べてあります。', '정원 전체를 이미 샅샅이 조사했습니다.'] },
  camp:{ name:['營火', 'たき火', '모닥불'], title:TIME, line:'For a little way the glare of my fire lit the path.', means:['我的火光照亮了前面一小段路。', '少しのあいだ、わたしの火の明かりが道を照らした。', '얼마 동안은 내 불빛이 길을 비춰 주었다.'] },
  stars:{ name:['望遠鏡', '望遠鏡', '망원경'], title:TIME, line:'Above me shone the stars, for the night was very clear.', means:['星星在我頭上閃耀，因為那晚的天空非常清朗。', '頭上には星が輝いていた。とても澄んだ夜だったのだ。', '머리 위로 별이 빛났다. 무척 맑은 밤이었기 때문이다.'] },
  beach:{ name:['海邊的火堆', '浜のたき火', '바닷가 모닥불'], title:TIME, line:'From the edge of the sea came a ripple and whisper.', means:['海的邊緣傳來漣漪和低語。', '海の際から、さざ波とささやきが聞こえてきた。', '바다 끝에서 잔물결과 속삭임이 들려왔다.'] },
  pavilion:{ name:['記分板', '得点板', '점수판'], title:TIME, line:'What’s the game?', means:['這是在玩什麼？', '何の遊びだい？', '무슨 놀이인가?'] },
  train:{ name:['蒸汽火車頭', '蒸気機関車', '증기 기관차'], title:HOLMES, line:'We had the carriage to ourselves save for an immense litter of papers', means:['車廂裡除了我們，就只有一大堆散亂的報紙', '車両には私たちだけで、あとは散らかった新聞の山があった', '객차에는 우리뿐이었고, 어지럽게 널린 신문 더미만 있었다'] },
};
// The night train leaves every twenty minutes, at the same moment for everyone. It rides for sixteen and stands at the station for four.
// Whoever is aboard at the station waits for the next ride, so that is the number they already share.
export const RIDE = 16 * 60000;
export function rideOf(now = Date.now()) { const into = now % SLOT, riding = into < RIDE; return { number:slotOf(now) + (riding ? 0 : 1), riding, minutes:Math.ceil(((riding ? RIDE : SLOT) - into) / 60000), left:(riding ? RIDE : SLOT) - into }; }
// Where everyone is told to go when nobody is anywhere yet: one place for each day of the world, the same for all, from one of its midnights to the next.
// A real day has twenty-four of them and moves on by five more. That makes 29, which no number of places here divides, so whoever
// comes at the same time each day still sees all the places, and each has its turn as often as the others.
const turnOf = (places, turn) => places[(turn + Math.floor(turn / 24) * 5) % places.length];
export const tonight = (places, now = Date.now()) => turnOf(places, nightOf(now).number);
// The place after that, and in how many minutes.
export const tomorrow = (places, now = Date.now()) => ({ name:turnOf(places, nightOf(now).number + 1), minutes:Math.ceil(nightOf(now).left / 60000) });
export const LANGUAGES = ['zh', 'ja', 'ko'];
// Everyone is in one place at a time; two or three to a place, on seats that differ each time.
export function residentsIn(place, places, seats, slot) {
  const roll = dice(slot * 31 + 7), order = residents.map(one => [roll(), one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one), at = places.indexOf(place);
  const mine = dice(slot * 97 + at), chairs = Array.from({ length:seats }, (_, i) => [mine(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  return order.filter((_, i) => i % places.length === at).map((one, i) => ({ ...one, wish:chairs[i], status:one.does[Math.floor(mine() * one.does.length)], chairs }));
}
// Half of those about are out of books and half were made by readers, as far as there are any.
export function guestsIn(place, places, seats, slot, made = []) {
  const all = residentsIn(place, places, seats, slot), told = made.length ? all.slice(0, 2) : all, { chairs } = all[0], roll = dice(slot * 53 + places.indexOf(place));
  return [...told, ...made.map((one, i) => ({ ...one, made:true, wish:chairs[told.length + i], chairs, status:one.does[Math.floor(roll() * one.does.length)] }))];
}
// Whoever is really there keeps the seat; a person out of a book moves over or stays away.
export function seated(people, guests) {
  const taken = new Set(people.map(person => person.seat));
  return guests.flatMap(guest => { const seat = [guest.wish, ...guest.chairs].find(one => !taken.has(one)); if (seat === undefined || taken.size > guest.chairs.length - 3) return []; taken.add(seat); return [{ ...guest, seat }]; });
}
