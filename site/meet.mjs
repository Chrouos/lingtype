// What was read is met once more by its meaning: a word in its sentence, and a few meanings to choose from. It asks only whether
// the word is recognised; to spell it from memory is asked for elsewhere, and counted apart.
import { escapeHtml } from './data.mjs';
import { gap, targetWords } from './recall.mjs';
import { usefulness } from './useful.mjs';
import { wholeWordOffset } from './notebook.mjs';
import { picture } from './pixels.mjs';

export const MOST = 3;
// Forms of one word, near enough: accept and accepted, glow and glowing.
const related = (a, b) => a === b || a.slice(0, 5) === b.slice(0, 5) || Math.min(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a));
// Words near enough in meaning that one could pass for the other. They are never offered beside each other.
const alike = `carefully gently slowly softly quietly quiet calm|strange curious odd queer peculiar unusual remarkable remarkably extraordinary extravagant wonderful|foolish silly stupid absurd humbug nonsense
said exclaimed murmured whispered cried replied answered continued proceeded spoke told shouted asked remarked|laughter laughed smile joy cheerfulness happy merry glad delighted pleased|home house neighborhood cottage building
rushing hurried quickly suddenly instantaneous fast swift haste velocity|path way road direction street|light lamp fire radiance bright brightening candle glow shone twinkled flame|ocean marine sea water wave|scent smell breeze wind air
thought thoughts reflect recalling think consider idea theories abstractions pensive introspective thoughtful wonder believe|looked gazed stared watched seen glanced noticed observed regarded perspective|brain mind consciousness reason sense wits
follow understand know learn discover discovery discovered found recalling remember perceive|movement travel walked journey went moved shuffling proceeded marched wandered|improved progress better growth developed advance
argument argumentative quarrel debate dispute discussion|agreed accepted admit promised allowed consent|interrupted collapsed stopped paused ceased ended finished conclude results|evidently exactly strictly certainly clearly plainly obviously surely truly
difficulty trouble problem obstacle|required needed wanted wished desired expect hoped|scholars historian teacher student professor scientific|anecdote account story tale report history|incident instance event accident case matter
breadth length thickness dimensions width height size|transitory instantaneous brief short moment|solid hard thick firm|ancestors ancient civilised savage old|conjuror wizard witch magician sorcerer|finger forefinger hand|trousers slippers shoes clothes
invest interest accumulate money gather collect|popular universally common general usual ordinary|laboratory experiment experimental verify verification investigations examine tested|against object refuse opposed|gentle soft tender kind mild|unfold open spread|patience tolerance|shared divided|please pleasant rewarding
surface plane flat ground|staying remained exist existence lived dwelt|convince inspired persuade encouraged|tendency habit custom|infirmity weakness ill sick feeble|overlook ignored forgot neglected|absent away gone missing|attract attention notice heed|freely easier easily|cube diagram geometry mathematical
fairy witch witches goblins giant gods monster|trick humbug cunning|robber robbers enemy enemies thief|eagle falcon|fowl fowls hens turkey duckling swan partridge quail birdie|castle palace barn attic cottage residence lodging cell academy|dust dirt muddy|pole club rod cane wand plank beam
coward grief pity fright despair astonishment startled trembling uneasily|captain chief judge|attack capture seized swooped|fiery blazed coals steam|crowing brayed growl growling|tumbled dipped mount|awoke aroused wakened waken|earn earned wages penny coppers rent fortune purse bargain|hives beehives honey
statue portrait|jewels necklace wreath wreaths|ugly horrible wicked coarse crude dingy awkward base|lonely bashful ashamed absent|grant granted allow mercy|risk trap plight ruin destruction pinch|bumped stinging scratched snap gnawed chafes|sunrise sunshine peep midnight|counting calculating dozen
feast porridge refreshment fare supper|honest truthful faithful|falsehood humbug|servant slave messenger page errand errands|compliments politely manners bowed gracefully behave|wise wisdom knowledge memory brain|shepherd flock cattle|admire admired praised|frowned complained|rags cloak veil frock lining|pebble rock stone|hoofs claws paw beak muzzle jaws|thirst thirsty hunger starve|pond lake brook river
plump broad thick|gaunt numb overwearied|tossed threw casting|dispute disputing objection complained|roaming slouched scamper wandered crawled hopping|branch branches pine oak bushes vine needles|statesman orator advisor|barrels pitcher|share divided`
  .split(/[|\n]/).map(group => group.split(' '));
const near = (a, b) => related(a, b) || alike.some(group => group.some(one => related(one, a)) && group.some(one => related(one, b)));

// Whether two meanings could be taken for each other: they are written with the same signs.
const bare = text => text.replace(/[（(].*?[)）]/g, '').replace(/[\s、，,。．.；;·・~〜…「」]/g, '');
export function meaningsMeet(a, b, language) {
  const one = bare(a), two = bare(b); if (!one || !two || one === two) return true;
  if (language === 'zh') { const [first, second] = [one, two].map(text => text.replace(/(?<=.)[的地得了著]$/, '').replaceAll('的', '')); return [...first].some(sign => second.includes(sign)); }
  if (language === 'ja') return [...one].some(sign => /\p{Script=Han}/u.test(sign) && two.includes(sign)) || one.slice(0, 2) === two.slice(0, 2);
  // The end of a Korean word is its grammar and says nothing.
  const share = (from, into) => [...from].slice(1, -1).some((sign, i) => into.includes(from.slice(i, i + 2)));
  return one[0] === two[0] || share(one, two) || share(two, one);
}
const LETTERS = { zh:/\p{Script=Han}/u, ja:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, ko:/\p{Script=Hangul}/u };
const usable = (text, language) => typeof text === 'string' && LETTERS[language].test(text) && !/[a-z]/i.test(text) && bare(text).length <= 14;

// What sort of word a meaning is given as: a noun among verbs would give itself away. Japanese and Korean endings tell it, best where
// both are known; Chinese has only 的 and 地, and the English word helps out. `row` is the word with its meanings in zh, ja and ko.
const final = text => (text.charCodeAt(text.length - 1) - 0xAC00) % 28;
export function kindOf(word, meaning, language, row = []) {
  const [zh, ja, ko] = ['zh', 'ja', 'ko'].map((code, i) => bare(row[i + 1] || (code === language ? meaning : '')));
  let kind = 'thing';
  if (/ly$/.test(word) && (/地$/.test(zh) || /[にとど]$/.test(ja) || /[게히]$/.test(ko)) || /[にへ]$/.test(ja) && /[로게히]$/.test(ko)) kind = 'how';
  // 바다 is the sea and 海 ends in no kana.
  else if (/다$/.test(ko) && !/[^\p{Script=Hiragana}]$/u.test(ja)) kind = final(ko.slice(0, -1)) === 20 ? 'did' : 'do';
  else if (!ko && /\p{Script=Han}.*[うくぐすつぬぶむる]$/u.test(ja)) kind = 'do';
  else if (!ko && /.{2}[ただ]$/.test(ja)) kind = 'did';
  else if (/.인$/.test(ko) && ja ? /[なの]$/.test(ja) : /.의$/.test(ko) && ja ? /の$/.test(ja) : ko ? final(ko) === 4 && (/[いなのただるくうすんてで]$/.test(ja) || !ja && /[은는한운된]$/.test(ko)) : ja ? /.{2}[いなの]$/.test(ja) : /的$/.test(zh)) kind = 'like';
  else if (/ing$/.test(word) && /[てで]$/.test(ja)) kind = 'like';
  else if (!ko && !ja) kind = /ed$/.test(word) ? 'did' : /ing$/.test(word) ? 'do' : 'thing';
  // What is "eating" in English is a word with 的 or without it, and "broken" may look like "broke".
  if (kind === 'like' && language === 'zh' && !/的$/.test(zh)) return 'do';
  return kind === 'like' && language === 'ja' && /[ただ]$/.test(ja) ? 'did' : kind;
}
const apart = (one, two) => one === two ? 0 : [one, two].every(kind => ['do', 'did'].includes(kind)) ? 2 : 8;
// A note in brackets explains the right meaning and gives it away beside the others: it is told after the answer.
const shown = text => text.replace(/\s*[（(][^）)]*[)）]\s*/g, ' ').trim();

// Meanings to choose from, the right one among them. `known` is all the word is known to mean, and `pool` what words
// mean, each with its kind. Null when there are not enough that are surely wrong.
export function choicesFor(word, meaning, pool, language, { known = [], random = Math.random } = {}) {
  if (!usable(meaning, language)) return null;
  const right = [meaning, ...known].filter(Boolean), wrong = [], size = bare(meaning).length, two = /[、,，]/.test(shown(meaning));
  const kind = pool.find(one => one.word === word && one.meaning === meaning)?.kind || kindOf(word, meaning, language);
  // Those that look like the right one come first, or it could be told by its form.
  const others = pool.filter(one => usable(one.meaning, language) && !near(one.word, word) && !right.some(text => meaningsMeet(text, one.meaning, language)))
    .map(one => ({ ...one, far:apart(one.kind || kindOf(one.word, one.meaning, language), kind) + Math.abs(bare(one.meaning).length - size) + (/[、,，]/.test(shown(one.meaning)) === two ? 0 : 3) + random() * 2 })).sort((a, b) => a.far - b.far);
  for (const one of others) { if (wrong.length === 3) break; if (!wrong.some(other => near(other.word, one.word) || meaningsMeet(other.meaning, one.meaning, language))) wrong.push(one); }
  if (wrong.length < 2) return null;
  const choices = wrong.map(one => shown(one.meaning)), answer = Math.floor(random() * (choices.length + 1)); choices.splice(answer, 0, shown(meaning));
  return { choices, answer };
}

// Words of what was read that are worth meeting again, best first: those the reader kept, those chosen for the text, then the useful ones.
export function wordsToMeet(sentences, { kept = [], chosen = [], title = '', skip = () => false } = {}) {
  const found = [], add = (word, sentence) => { if (!skip(word) && !found.some(one => related(one.word, word))) found.push({ word, sentence }); };
  const lines = sentences.map(text => text.trim()).filter(text => !/[\uE000-\uF8FF]/.test(text)), where = word => lines.findLast(line => wholeWordOffset(line, word) >= 0);
  for (const word of [...kept, ...chosen]) { const line = where(word); if (line) add(word, line); }
  // One from a sentence, then another, so that they come from all over the text.
  const ranked = lines.slice(-60).map(line => ({ line, words:targetWords(line, { title }).filter(word => usefulness(word) >= 0) }));
  for (let i = 0; i < 2 && found.length < 12; i++) for (const { line, words } of [...ranked].reverse()) if (words[i]) add(words[i], line);
  return found;
}

export function createMeet({ t, say = () => {}, hear = () => {}, answered = () => {}, known = () => {}, keep = () => {}, has = () => true, reduced = () => false }) {
  const doc = globalThis.document; let run = null, timer;
  const question = () => run?.questions[run.at];
  function paint() {
    const one = question(), { box, told, questions, at, foot } = run, focused = box.contains?.(doc.activeElement);
    if (!one) {
      // What was asked, once more in one look.
      box.innerHTML = `<div class="meet-head"><span>${escapeHtml(t('meet.done'))}</span></div><ul class="meet-list">${questions.filter(item => item.state).map(item => `<li data-state="${item.state}"><b lang="en">${escapeHtml(item.word)}</b><span>${escapeHtml(item.meaning)}</span>${item.state === 'right' && !has(item.word) ? `<button type="button" class="btn-quiet" data-meet="keep" data-word="${escapeHtml(item.word)}">${escapeHtml(t('lookup.keep'))}</button>` : `<small>${escapeHtml(t({ right:'meet.right', wrong:'meet.later', known:'meet.away' }[item.state]))}</small>`}</li>`).join('')}</ul>${foot ? `<p class="meet-foot small muted">${escapeHtml(foot)}</p>` : ''}`;
      if (run.modal) box.innerHTML += `<div class="meet-foot"><button type="button" class="btn primary" data-meet="next">${escapeHtml(t(run.more ? 'meet.spell' : 'night.back'))}<kbd>Enter</kbd></button></div>`;
    } else {
      const [before, after] = gap(one.sentence, one.word) || ['', ''], word = one.sentence.slice(before.length, before.length + one.word.length) || one.word;
      box.innerHTML = `<div class="meet-head"><span>${escapeHtml(t('meet.title'))}</span><small>${at + 1}／${questions.length}</small></div><p class="meet-line" lang="en"><span>${escapeHtml(before)}<b>${escapeHtml(word)}</b>${escapeHtml(after)}</span><button type="button" class="hear needs-voice" data-meet="hear" aria-label="${escapeHtml(t('hear.word', { word:one.word }))}">${picture('hear')}</button></p><div class="meet-choices" role="group" aria-label="${escapeHtml(t('meet.title'))}">${one.choices.map((choice, i) => `<button type="button" data-meet-choice="${i}"${told === null ? '' : ` aria-disabled="true" data-is="${i === one.answer ? 'right' : i === told ? 'wrong' : ''}"`}>${run.digits ? `<kbd>${i + 1}</kbd>` : ''}<span>${escapeHtml(choice)}</span></button>`).join('')}</div><div class="meet-foot">${told === null ? `<button type="button" class="btn-quiet" data-meet="known">${escapeHtml(t('meet.known'))}${run.digits ? '<kbd>0</kbd>' : ''}</button>${run.skip ? `<button type="button" class="btn-quiet" data-meet="skip">${escapeHtml(t('night.skip'))}<kbd>Esc</kbd></button>` : ''}` : `<span class="meet-note">${escapeHtml(t(told === one.answer ? 'meet.right' : 'meet.wrong'))}</span>${told === one.answer ? '' : `<button type="button" class="btn-quiet" data-meet="next">${escapeHtml(t('meet.next'))}<kbd>${escapeHtml(t('meet.space'))}</kbd></button>`}`}</div>`;
    }
    if (run.modal || focused) (box.querySelector(told === null ? '[data-meet-choice],[data-meet="next"]' : '[data-meet="next"]') || box).focus?.({ preventScroll:true });
  }
  function ask() {
    const one = question(); run.told = null; paint(); run.box.hidden = false; run.asked();
    if (one) run.say(`${t('meet.title')} ${one.word}. ${one.sentence} ${one.choices.map((choice, i) => `${i + 1} ${choice}`).join('; ')}`); else run.done();
  }
  function next() { clearTimeout(timer); if (!run) return; if (!question()) { const { finished } = run; close(); finished?.(); return; } run.at++; ask(); }
  function choose(index) {
    const one = question(); if (!one || run.told !== null || !(index < one.choices.length)) return;
    const right = index === one.answer; run.told = index; one.state = right ? 'right' : 'wrong'; answered(one, right); paint();
    run.say(`${t(right ? 'meet.right' : 'meet.wrong')} ${one.word}: ${one.meaning}`);
    if (right) timer = setTimeout(next, 1100);
  }
  function put() { const one = question(); if (!one || run.told !== null) return; one.state = 'known'; known(one.word); next(); }
  function close() { clearTimeout(timer); if (!run) return; const { box } = run; run = null; box.hidden = true; box.innerHTML = ''; }
  function leave() { const { finished } = run; close(); finished?.(true); }
  doc?.addEventListener?.('click', event => {
    const button = run?.box.contains?.(event.target) && event.target.closest('[data-meet],[data-meet-choice]'); if (!button) return;
    const act = button.dataset.meet;
    if (act === 'hear') hear(question().word); else if (act === 'known') put(); else if (act === 'next') next(); else if (act === 'skip') leave();
    else if (act === 'keep') { keep(run.questions.find(one => one.word === button.dataset.word)); paint(); } else choose(Number(button.dataset.meetChoice));
  });
  // The place where the reader types stays theirs: a press on a card takes nothing away from it.
  doc?.addEventListener?.('mousedown', event => { if (run?.floats && run.box.contains(event.target)) event.preventDefault(); });
  doc?.addEventListener?.('keydown', event => {
    if (!run || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || !run.box.checkVisibility?.()) return;
    const dialog = doc.querySelector('dialog[open]'); if (dialog && !dialog.contains(run.box) || !run.floats && doc.activeElement?.matches?.('input,textarea,select')) return;
    const digit = run.digits && /^[0-4]$/.test(event.key) ? Number(event.key) : -1; let used = true;
    if (question() && digit > 0 && digit <= question().choices.length) { if (!event.repeat) choose(digit - 1); } else if (question() && !digit) { if (!event.repeat) put(); }
    else if (event.key === 'Escape' && run.skip) leave();
    else if (run.told !== null && question() && run.told !== question().answer && (event.key === ' ' || event.key === 'Enter' && run.skip)) { if (!event.repeat) next(); }
    else used = false;
    if (used) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  return {
    // `floats` over a text being typed, `modal` in a window of its own, or else a part of the page it is on. Without `digits` the figures
    // belong to that text, which begins with one.
    start(box, questions, { floats = false, modal = false, skip = floats || modal, more = false, digits = true, foot = '', finished = null, done = () => {}, asked = () => {}, speak = say } = {}) { close(); run = { box, questions, at:0, told:null, floats, modal, skip, more, digits, foot, finished, done, asked, say:speak }; ask(); },
    // The same questions where the page has been drawn again.
    move(box) { if (!run) return; run.box = box; box.hidden = false; paint(); },
    close, get open() { return Boolean(run); }, get questions() { return run?.questions || []; },
  };
}
