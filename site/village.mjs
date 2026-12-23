// What there is to do with those who are always about: townsfolk who say everyday things, people out of books who sign
// for whoever repeats their line, and a relay against one of them while nobody else is there.
import { escapeHtml } from './data.mjs';
import { residents } from './moment.mjs';
import { typeable } from './sentences.mjs';

// Each says what one hears in any town, with what it means in Chinese, Japanese and Korean.
export const folk = [
  { name:['麵包師傅', 'パン屋さん', '빵집 주인'], lines:[
    ['Good evening! The bread is still warm.', ['晚安！麵包還是熱的。', 'こんばんは！パンはまだ温かいですよ。', '안녕하세요! 빵이 아직 따뜻해요.']],
    ['Would you like to try some?', ['要不要嚐一點？', '少し食べてみますか？', '좀 드셔 보실래요?']],
    ['I get up at four every morning.', ['我每天早上四點起床。', '毎朝四時に起きるんです。', '저는 매일 아침 네 시에 일어나요.']],
    ['Come back tomorrow for apple pie!', ['明天再來，有蘋果派！', '明日はアップルパイがありますよ！', '내일 또 오세요, 사과 파이가 있어요!']]] },
  { name:['郵差', '郵便屋さん', '우체부'], lines:[
    ['I have a letter for the house on the corner.', ['我有一封信要送到轉角那間房子。', '角の家に手紙があるんです。', '모퉁이 집에 온 편지가 있어요.']],
    ['Excuse me, is this your umbrella?', ['不好意思，這是你的雨傘嗎？', 'すみません、これはあなたの傘ですか？', '실례합니다, 이거 당신 우산인가요?']],
    ['It looks like it will rain later.', ['晚點好像會下雨。', 'あとで雨が降りそうですね。', '이따가 비가 올 것 같네요.']],
    ['Have a nice walk!', ['散步愉快！', '楽しいお散歩を！', '즐거운 산책 되세요!']]] },
  { name:['園丁', '庭師', '정원사'], lines:[
    ['These flowers only open at night.', ['這些花只在晚上開。', 'この花は夜にだけ咲くんです。', '이 꽃들은 밤에만 피어요.']],
    ['Could you hold this for a second?', ['可以幫我拿一下這個嗎？', 'ちょっとこれを持ってもらえますか？', '이것 좀 잠깐 들어 주실래요?']],
    ['Take your time. There is no hurry here.', ['慢慢來，這裡不用趕。', 'ごゆっくり。ここでは急がなくていいんです。', '천천히 하세요. 여기선 서두를 필요 없어요.']],
    ['How was your day?', ['你今天過得怎麼樣？', '今日はどんな一日でしたか？', '오늘 하루 어땠어요?']]] },
  { name:['點燈人', '点灯夫', '가로등지기'], lines:[
    ['I have forty lamps to light tonight.', ['我今晚有四十盞燈要點。', '今夜は四十個の明かりをともすんです。', '오늘 밤 등불을 마흔 개 켜야 해요.']],
    ['Mind the step. It is a little dark there.', ['小心台階，那裡有點暗。', '段差に気をつけて、そこは少し暗いから。', '발밑 조심하세요, 거긴 조금 어두워요.']],
    ['I am looking for my ladder. Have you seen it?', ['我在找我的梯子，你有看到嗎？', 'はしごを探しているんです。見ませんでしたか？', '제 사다리를 찾고 있어요. 혹시 보셨어요?']],
    ['The stars are beautiful tonight.', ['今晚的星星真美。', '今夜は星がきれいですね。', '오늘 밤 별이 참 예쁘네요.']]] },
  { name:['說書人', '語り部', '이야기꾼'], lines:[
    ['What are you reading these days?', ['你最近在讀什麼？', '最近は何を読んでいますか？', '요즘 무슨 책 읽어요?']],
    ['I know a good story about this fountain.', ['我知道一個關於這座噴泉的好故事。', 'この噴水には、いい話があるんですよ。', '이 분수에 얽힌 재미있는 이야기를 알아요.']],
    ['One more page, and then to bed.', ['再看一頁就去睡。', 'あと一ページ読んだら寝ます。', '한 쪽만 더 읽고 자야죠.']],
    ['Let me know how it ends!', ['看完告訴我結局！', '結末を教えてくださいね！', '결말이 어떻게 되는지 알려 주세요!']]] },
];

const letters = text => typeable(text).normalize('NFD').replace(/\p{M}/gu, '');
// How far a line has been said after someone. Only letters and numbers count, so nobody stumbles over a comma or a capital.
export function echo(line, typed) {
  const said = letters(line).toLowerCase(), wrote = [...letters(typed).toLowerCase().replace(/[^a-z0-9]/g, '')]; let at = 0, used = 0;
  const skip = () => { while (at < said.length && !/[a-z0-9]/.test(said[at])) at++; };
  for (skip(); used < wrote.length && at < said.length && wrote[used] === said[at]; skip()) { used++; at++; }
  return { at, wrong:used < wrote.length, done:at >= said.length && used >= wrote.length && used > 0 };
}

const KEY = 'lingtype-signed', known = new Set(residents.map(one => one.id));
export const validSigned = value => Array.isArray(value) && value.length <= residents.length && new Set(value).size === value.length && value.every(id => known.has(id));
export function readSigned(storage) { try { const saved = JSON.parse(storage?.getItem(KEY)); return validSigned(saved) ? saved : []; } catch { return []; } }
export function sign(storage, id) {
  const had = readSigned(storage); if (had.includes(id) || !known.has(id)) return false;
  try { storage?.setItem(KEY, JSON.stringify([...had, id])); } catch { return false; }
  return true;
}
// The book of signatures: a face for everyone who has signed, and an outline for those still to be met.
export function signaturesHtml({ signed, face, t, index }) {
  return `<h2 class="board-title">${escapeHtml(t('sign.title'))} <small>${signed.length}／${residents.length}</small></h2><p class="sign-note">${escapeHtml(t('sign.note'))}</p>${[...new Set(residents.map(one => one.title))].map(title => `<section class="signatures"><h3 lang="en">${escapeHtml(title)}</h3><ul>${residents.filter(one => one.title === title).map(one => { const has = signed.includes(one.id); return `<li class="${has ? 'signed' : ''}"${has ? ` title="${escapeHtml(one.line)}"` : ''}>${face(one.look)}<b>${escapeHtml(has ? one.name[index] : '？')}</b></li>`; }).join('')}</ul></section>`).join('')}`;
}

// A relay with somebody out of a book, in the shape the game of real readers has, played on this page alone.
const PACE = 5, LONGEST = 10;
export function createDuel({ title, pieces, me, other, id = `solo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, now = Date.now }) {
  const began = now(), players = [{ ...me, letters:0 }, { ...other, letters:0 }]; let turn = 0, typed = 0, version = 1, since = began, seconds = 0, pace = PACE;
  const who = () => turn % 2, over = () => turn >= pieces.length;
  function next() {
    // A little slower than the reader just was, but no turn is long to watch.
    if (who() === 0) pace = Math.min(12, Math.max(PACE, pieces[turn].length / Math.max(1, (now() - since) / 1000) * .9));
    players[who()].letters += pieces[turn].length; turn++; typed = 0; since = now(); version++; if (over()) seconds = Math.max(1, Math.round((since - began) / 1000)); }
  return {
    // The other one thinks for a moment and then types at an even pace.
    tick() { if (over() || who() !== 1) return; const done = Math.floor((now() - since - 900) / 1000 * Math.max(pace, pieces[turn].length / LONGEST)); if (done >= pieces[turn].length) next(); else typed = Math.max(0, done); },
    type(at, count, done) { if (over() || who() !== 0 || at !== turn) return; if (done) next(); else typed = Math.max(typed, count); },
    state() { return { id, version, title, phase:over() ? 'done' : 'play', pieces, turn:Math.min(turn, pieces.length), typed, who:who(), me:0, seconds:seconds || Math.round((now() - began) / 1000), left:99, players, gone:[] }; },
  };
}
