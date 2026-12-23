// What the world is like for twenty minutes at a time: the weather, and which people out of the books are about.
// It follows from the clock alone, so everyone who looks sees the same.
const SLOT = 20 * 60000;
export const slotOf = (now = Date.now()) => Math.floor(now / SLOT);
function dice(seed) { let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), a | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

const SKIES = [['clear', 24], ['rain', 20], ['snow', 14], ['petals', 13], ['fireflies', 14], ['meteors', 15]];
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
